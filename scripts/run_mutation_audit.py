"""Windows-11-safe single-point AST mutation testing runner for PulseGrid VTF core."""

from __future__ import annotations

import argparse
import ast
from dataclasses import asdict, dataclass
from datetime import datetime, timezone
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
import time

REPO_ROOT: Path = Path(__file__).resolve().parents[1]

TARGET_FILES: tuple[Path, ...] = (
    Path("src/pulsegrid/core/solver.py"),
    Path("src/pulsegrid/core/grader.py"),
)
BOUNDARY_TEST_FILE: str = "tests/test_core_boundaries.py"
DEFAULT_OUTPUT_DIR: Path = Path("artifacts/validation")
DEFAULT_TIMEOUT_SEC: int = 30

COMPARE_OP_SWAPS: dict[type[ast.cmpop], tuple[type[ast.cmpop], str, str]] = {
    ast.Lt: (ast.LtE, "<", "<="),
    ast.LtE: (ast.Lt, "<=", "<"),
    ast.Gt: (ast.GtE, ">", ">="),
    ast.GtE: (ast.Gt, ">=", ">"),
    ast.Eq: (ast.NotEq, "==", "!="),
    ast.NotEq: (ast.Eq, "!=", "=="),
}

BOOL_OP_SWAPS: dict[type[ast.boolop], tuple[type[ast.boolop], str, str]] = {
    ast.And: (ast.Or, "and", "or"),
    ast.Or: (ast.And, "or", "and"),
}

BIN_OP_SWAPS: dict[type[ast.operator], tuple[type[ast.operator], str, str]] = {
    ast.Add: (ast.Sub, "+", "-"),
    ast.Sub: (ast.Add, "-", "+"),
}


@dataclass(frozen=True)
class MutantSite:
    """Descriptor for a single deterministic AST mutation point."""

    mutant_id: str
    file_relpath: str
    site_index: int
    lineno: int
    col_offset: int
    category: str
    original: str
    mutated: str
    source_line: str


@dataclass(frozen=True)
class MutantOutcome:
    """Execution result for a single evaluated AST mutant."""

    mutant_id: str
    file_relpath: str
    lineno: int
    col_offset: int
    category: str
    original: str
    mutated: str
    source_line: str
    status: str
    reason: str
    duration_sec: float


def _collect_mutant_sites(source_text: str, file_relpath: str) -> list[MutantSite]:
    """Deterministically enumerate all single-point AST mutation sites in source_text."""
    tree = ast.parse(source_text, filename=file_relpath)
    lines = source_text.splitlines()
    sites: list[MutantSite] = []
    site_counter = 0

    for node in ast.walk(tree):
        lineno = getattr(node, "lineno", 0)
        col_offset = getattr(node, "col_offset", 0)
        raw_line = lines[lineno - 1].strip() if 1 <= lineno <= len(lines) else ""

        if isinstance(node, ast.Compare):
            for op in node.ops:
                swap = COMPARE_OP_SWAPS.get(type(op))
                if swap is not None:
                    _, orig_tok, mut_tok = swap
                    site_counter += 1
                    sites.append(
                        MutantSite(
                            mutant_id=f"{Path(file_relpath).stem}_M{site_counter:03d}",
                            file_relpath=file_relpath,
                            site_index=site_counter - 1,
                            lineno=lineno,
                            col_offset=col_offset,
                            category="compare_op",
                            original=orig_tok,
                            mutated=mut_tok,
                            source_line=raw_line,
                        )
                    )
        elif isinstance(node, ast.BoolOp):
            swap = BOOL_OP_SWAPS.get(type(node.op))
            if swap is not None:
                _, orig_tok, mut_tok = swap
                site_counter += 1
                sites.append(
                    MutantSite(
                        mutant_id=f"{Path(file_relpath).stem}_M{site_counter:03d}",
                        file_relpath=file_relpath,
                        site_index=site_counter - 1,
                        lineno=lineno,
                        col_offset=col_offset,
                        category="bool_op",
                        original=orig_tok,
                        mutated=mut_tok,
                        source_line=raw_line,
                    )
                )
        elif isinstance(node, ast.BinOp):
            swap = BIN_OP_SWAPS.get(type(node.op))
            if swap is not None:
                _, orig_tok, mut_tok = swap
                site_counter += 1
                sites.append(
                    MutantSite(
                        mutant_id=f"{Path(file_relpath).stem}_M{site_counter:03d}",
                        file_relpath=file_relpath,
                        site_index=site_counter - 1,
                        lineno=lineno,
                        col_offset=col_offset,
                        category="bin_op",
                        original=orig_tok,
                        mutated=mut_tok,
                        source_line=raw_line,
                    )
                )
        elif isinstance(node, ast.AugAssign):
            swap = BIN_OP_SWAPS.get(type(node.op))
            if swap is not None:
                _, orig_tok, mut_tok = swap
                site_counter += 1
                sites.append(
                    MutantSite(
                        mutant_id=f"{Path(file_relpath).stem}_M{site_counter:03d}",
                        file_relpath=file_relpath,
                        site_index=site_counter - 1,
                        lineno=lineno,
                        col_offset=col_offset,
                        category="aug_assign_op",
                        original=f"{orig_tok}=",
                        mutated=f"{mut_tok}=",
                        source_line=raw_line,
                    )
                )
        elif isinstance(node, ast.Constant) and type(node.value) is int:
            if node.value in (0, 1):
                orig_val = node.value
                mut_val = 1 if orig_val == 0 else 0
                site_counter += 1
                sites.append(
                    MutantSite(
                        mutant_id=f"{Path(file_relpath).stem}_M{site_counter:03d}",
                        file_relpath=file_relpath,
                        site_index=site_counter - 1,
                        lineno=lineno,
                        col_offset=col_offset,
                        category="int_constant",
                        original=str(orig_val),
                        mutated=str(mut_val),
                        source_line=raw_line,
                    )
                )

    return sites


def _apply_single_mutation(source_text: str, target_site_index: int) -> str:
    """Return unparsed Python source with exactly one AST site mutated."""
    tree = ast.parse(source_text)
    current_index = 0
    mutated = False

    for node in ast.walk(tree):
        if mutated:
            break

        if isinstance(node, ast.Compare):
            for op_idx, op in enumerate(node.ops):
                swap = COMPARE_OP_SWAPS.get(type(op))
                if swap is not None:
                    if current_index == target_site_index:
                        new_op_cls, _, _ = swap
                        node.ops[op_idx] = new_op_cls()
                        mutated = True
                        break
                    current_index += 1
        elif isinstance(node, ast.BoolOp):
            swap = BOOL_OP_SWAPS.get(type(node.op))
            if swap is not None:
                if current_index == target_site_index:
                    new_op_cls, _, _ = swap
                    node.op = new_op_cls()
                    mutated = True
                    break
                current_index += 1
        elif isinstance(node, ast.BinOp):
            swap = BIN_OP_SWAPS.get(type(node.op))
            if swap is not None:
                if current_index == target_site_index:
                    new_op_cls, _, _ = swap
                    node.op = new_op_cls()
                    mutated = True
                    break
                current_index += 1
        elif isinstance(node, ast.AugAssign):
            swap = BIN_OP_SWAPS.get(type(node.op))
            if swap is not None:
                if current_index == target_site_index:
                    new_op_cls, _, _ = swap
                    node.op = new_op_cls()
                    mutated = True
                    break
                current_index += 1
        elif isinstance(node, ast.Constant) and type(node.value) is int:
            if node.value in (0, 1):
                if current_index == target_site_index:
                    node.value = 1 if node.value == 0 else 0
                    mutated = True
                    break
                current_index += 1

    if not mutated:
        raise RuntimeError(f"Failed to locate mutation site index {target_site_index}.")

    ast.fix_missing_locations(tree)
    mutated_source = ast.unparse(tree) + "\n"
    ast.parse(mutated_source)
    return mutated_source


def _resolve_pytest_command() -> list[str]:
    """Prefer `uv run pytest -q tests/test_core_boundaries.py` with stdlib fallback."""
    if shutil.which("uv") is not None:
        return ["uv", "run", "pytest", "-q", BOUNDARY_TEST_FILE]
    return [sys.executable, "-m", "pytest", "-q", BOUNDARY_TEST_FILE]


def _clear_pycache_for_file(file_path: Path) -> None:
    """Remove stale bytecode caches so Python always executes the mutated source."""
    pycache_dir = file_path.parent / "__pycache__"
    if not pycache_dir.is_dir():
        return
    stem = file_path.stem
    for pyc_file in pycache_dir.glob(f"{stem}.*.pyc"):
        try:
            pyc_file.unlink()
        except OSError:
            pass


def _run_pytest_subprocess(
    command: list[str],
    cwd: Path,
    timeout_sec: int,
) -> tuple[str, str, float]:
    """Run boundary test suite and classify outcome as KILLED or SURVIVED."""
    env = dict(os.environ)
    env["PYTHONDONTWRITEBYTECODE"] = "1"
    start = time.perf_counter()
    try:
        completed = subprocess.run(
            command,
            cwd=str(cwd),
            env=env,
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
            text=True,
            timeout=timeout_sec,
            check=False,
        )
    except subprocess.TimeoutExpired:
        elapsed = time.perf_counter() - start
        return ("KILLED", f"timeout>{timeout_sec}s", round(elapsed, 3))

    elapsed = time.perf_counter() - start
    if completed.returncode != 0:
        return ("KILLED", f"pytest_exit_{completed.returncode}", round(elapsed, 3))
    return ("SURVIVED", "pytest_passed", round(elapsed, 3))


def _render_markdown_report(report: dict[str, object]) -> str:
    """Format a judge-readable Markdown mutation testing audit report."""
    per_file = report["per_file_summary"]
    outcomes = report["mutants"]
    assert isinstance(per_file, list)
    assert isinstance(outcomes, list)

    lines: list[str] = [
        "# PulseGrid VTF — AST Mutation Audit Report",
        "",
        f"- **Generated (UTC):** `{report['generated_at_utc']}`",
        f"- **Test Command:** `{report['test_command']}`",
        f"- **Total Mutants:** `{report['total_mutants']}`",
        f"- **Killed:** `{report['killed']}`",
        f"- **Survived:** `{report['survived']}`",
        f"- **Mutation Score:** **`{report['mutation_score_pct']:.2f}%`**",
        "",
        "## Per-File Summary",
        "",
        "| Target File | Total | Killed | Survived | Mutation Score |",
        "| --- | ---: | ---: | ---: | ---: |",
    ]

    for row in per_file:
        lines.append(
            f"| `{row['file_relpath']}` | {row['total']} | {row['killed']} | "
            f"{row['survived']} | **{row['mutation_score_pct']:.2f}%** |"
        )

    survived_items = [item for item in outcomes if item["status"] == "SURVIVED"]
    lines.append("")
    lines.append("## Survived Mutants")
    lines.append("")
    if not survived_items:
        lines.append("All generated AST mutants were killed (0 survived).")
    else:
        lines.extend(
            [
                "| Mutant ID | File | Line | Category | Mutation | Source Context |",
                "| --- | --- | ---: | --- | --- | --- |",
            ]
        )
        for item in survived_items:
            context = str(item["source_line"]).replace("|", "\\|")
            lines.append(
                f"| `{item['mutant_id']}` | `{item['file_relpath']}` | {item['lineno']} | "
                f"`{item['category']}` | `{item['original']}` -> `{item['mutated']}` | "
                f"`{context}` |"
            )

    lines.append("")
    return "\n".join(lines)


def run_mutation_audit(
    repo_root: Path,
    output_dir: Path,
    timeout_sec: int = DEFAULT_TIMEOUT_SEC,
    dry_run: bool = False,
) -> dict[str, object]:
    """Execute single-point AST mutation testing across core solver and grader modules."""
    pytest_cmd = _resolve_pytest_command()
    outcomes: list[MutantOutcome] = []
    per_file_summary: list[dict[str, object]] = []

    if not dry_run:
        baseline_status, baseline_reason, _ = _run_pytest_subprocess(
            pytest_cmd, repo_root, timeout_sec
        )
        if baseline_status != "SURVIVED":
            raise RuntimeError(
                f"Baseline test suite failed before mutation audit ({baseline_reason}). "
                f"Fix failing tests before running mutation analysis."
            )

    for rel_path in TARGET_FILES:
        abs_path = repo_root / rel_path
        posix_rel = rel_path.as_posix()
        original_bytes = abs_path.read_bytes()
        original_text = original_bytes.decode("utf-8")
        sites = _collect_mutant_sites(original_text, posix_rel)

        file_killed = 0
        file_survived = 0

        for site in sites:
            mutated_source = _apply_single_mutation(original_text, site.site_index)
            if dry_run:
                status, reason, duration = ("DRY_RUN", "unparse_verified", 0.0)
            else:
                try:
                    _clear_pycache_for_file(abs_path)
                    abs_path.write_text(mutated_source, encoding="utf-8", newline="\n")
                    status, reason, duration = _run_pytest_subprocess(
                        pytest_cmd, repo_root, timeout_sec
                    )
                finally:
                    abs_path.write_bytes(original_bytes)
                    _clear_pycache_for_file(abs_path)

            if status == "KILLED":
                file_killed += 1
            elif status == "SURVIVED":
                file_survived += 1

            outcomes.append(
                MutantOutcome(
                    mutant_id=site.mutant_id,
                    file_relpath=site.file_relpath,
                    lineno=site.lineno,
                    col_offset=site.col_offset,
                    category=site.category,
                    original=site.original,
                    mutated=site.mutated,
                    source_line=site.source_line,
                    status=status,
                    reason=reason,
                    duration_sec=duration,
                )
            )

        file_total = len(sites)
        file_score = (file_killed / file_total * 100.0) if file_total > 0 else 0.0
        per_file_summary.append(
            {
                "file_relpath": posix_rel,
                "total": file_total,
                "killed": file_killed,
                "survived": file_survived,
                "mutation_score_pct": round(file_score, 2),
            }
        )

    total_mutants = len(outcomes)
    total_killed = sum(1 for item in outcomes if item.status == "KILLED")
    total_survived = sum(1 for item in outcomes if item.status == "SURVIVED")
    mutation_score_pct = (
        round((total_killed / total_mutants) * 100.0, 2) if total_mutants > 0 else 0.0
    )

    report: dict[str, object] = {
        "generated_at_utc": datetime.now(timezone.utc).isoformat(),
        "test_command": " ".join(pytest_cmd),
        "dry_run": dry_run,
        "total_mutants": total_mutants,
        "killed": total_killed,
        "survived": total_survived,
        "mutation_score_pct": mutation_score_pct,
        "per_file_summary": per_file_summary,
        "mutants": [asdict(item) for item in outcomes],
    }

    resolved_out = output_dir if output_dir.is_absolute() else (repo_root / output_dir)
    resolved_out.mkdir(parents=True, exist_ok=True)

    json_path = resolved_out / "mutation_report.json"
    json_path.write_text(
        json.dumps(report, indent=2, ensure_ascii=True) + "\n",
        encoding="utf-8",
    )

    md_path = resolved_out / "mutation_report.md"
    md_path.write_text(_render_markdown_report(report), encoding="utf-8")

    return report


def _parse_args() -> argparse.Namespace:
    """Parse CLI arguments for the mutation audit script."""
    parser = argparse.ArgumentParser(
        description="Run Windows-11-safe single-point AST mutation testing on PulseGrid core."
    )
    parser.add_argument(
        "--output-dir",
        type=Path,
        default=DEFAULT_OUTPUT_DIR,
        help="Directory for mutation_report.json and mutation_report.md.",
    )
    parser.add_argument(
        "--timeout",
        type=int,
        default=DEFAULT_TIMEOUT_SEC,
        help="Per-mutant pytest timeout in seconds.",
    )
    parser.add_argument(
        "--dry-run",
        action="store_true",
        help="Enumerate and verify AST mutants without executing pytest.",
    )
    return parser.parse_args()


def main() -> int:
    """CLI entry point returning 0 on completion."""
    args = _parse_args()
    report = run_mutation_audit(
        repo_root=REPO_ROOT,
        output_dir=args.output_dir,
        timeout_sec=args.timeout,
        dry_run=args.dry_run,
    )
    print(
        f"Mutation Audit Complete: {report['killed']}/{report['total_mutants']} killed "
        f"({report['mutation_score_pct']:.2f}%), {report['survived']} survived."
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

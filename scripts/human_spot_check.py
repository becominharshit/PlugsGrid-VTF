"""Interactive 20-task stratified human spot-check CLI for PulseGrid VTF."""

from __future__ import annotations

import argparse
from collections import defaultdict
from datetime import datetime, timezone
import json
from pathlib import Path
import random

from pulsegrid.core.grader import LEGEND_SUFFIX_PATTERN
from pulsegrid.core.schemas import TelemetryWorldState
from pulsegrid.core.solver import solve_world_state

DEFAULT_REPO_ROOT: Path = Path(__file__).resolve().parents[1]
DEFAULT_OUTPUT_PATH: Path = Path("artifacts/validation/human_spot_check.md")


def _select_stratified_sample(
    manifest_tasks: list[dict[str, object]],
    count: int,
    seed: int,
) -> list[dict[str, object]]:
    """Sample `count` tasks deterministically across (difficulty, task_type) strata."""
    if count >= len(manifest_tasks):
        return list(manifest_tasks)

    rng = random.Random(seed)
    buckets: dict[tuple[str, str], list[dict[str, object]]] = defaultdict(list)
    for entry in manifest_tasks:
        key = (str(entry.get("difficulty", "")), str(entry.get("task_type", "")))
        buckets[key].append(entry)

    ordered_keys = sorted(buckets.keys())
    for key in ordered_keys:
        rng.shuffle(buckets[key])

    selected: list[dict[str, object]] = []
    cursor = 0
    while len(selected) < count:
        added_this_round = False
        for key in ordered_keys:
            bucket = buckets[key]
            if cursor < len(bucket):
                selected.append(bucket[cursor])
                added_this_round = True
                if len(selected) >= count:
                    break
        if not added_this_round:
            break
        cursor += 1

    return selected


def _normalize_human_guess(
    raw_guess: str,
    ws: TelemetryWorldState,
    expected_answer: int | str,
) -> tuple[int | str | None, bool]:
    """Normalize a human's typed input and compare against solver ground truth."""
    trimmed = raw_guess.strip()
    if not trimmed:
        return None, False

    if isinstance(expected_answer, int) and not isinstance(expected_answer, bool):
        try:
            parsed_int = int(trimmed)
        except ValueError:
            return trimmed, False
        return parsed_int, parsed_int == expected_answer

    cleaned = LEGEND_SUFFIX_PATTERN.sub("", trimmed).strip()
    for spec in ws.series:
        if cleaned.lower() == spec.name.lower():
            return spec.name, spec.name == str(expected_answer)
    return cleaned, cleaned.lower() == str(expected_answer).lower()


def _render_spot_check_markdown(
    rows: list[dict[str, object]],
    seed: int,
    completed_utc: str,
) -> str:
    """Render a concise Markdown report of human-vs-solver agreement."""
    total = len(rows)
    agreed = sum(1 for row in rows if bool(row["agreed"]))
    agreement_pct = round((agreed / total) * 100.0, 2) if total > 0 else 0.0

    lines: list[str] = [
        "# PulseGrid VTF — Interactive Human Spot-Check Report",
        "",
        f"- **Completed (UTC):** `{completed_utc}`",
        f"- **Sampling Seed:** `{seed}`",
        f"- **Tasks Completed:** `{total}`",
        f"- **Human vs. Solver Agreement:** **`{agreed}/{total}` (`{agreement_pct:.2f}%`)**",
        "",
        "| # | Task ID | Difficulty | Task Type | Human Answer | Solver Answer | Agreed |",
        "| ---: | --- | --- | --- | --- | --- | :---: |",
    ]
    for idx, row in enumerate(rows, start=1):
        agreed_label = "YES" if bool(row["agreed"]) else "NO"
        lines.append(
            f"| {idx} | `{row['task_id']}` | `{row['difficulty']}` | "
            f"`{row['task_type']}` | `{row['human_answer']}` | "
            f"`{row['solver_answer']}` | {agreed_label} |"
        )
    lines.append("")
    return "\n".join(lines)


def run_human_spot_check(
    repo_root: Path,
    output_path: Path,
    count: int = 20,
    seed: int = 2026,
    dry_run: bool = False,
) -> int:
    """Run the stratified 20-task interactive human spot-check (or --dry-run check)."""
    dataset_dir = repo_root / "artifacts" / "dataset"
    manifest_path = dataset_dir / "manifest.json"
    if not manifest_path.is_file():
        raise FileNotFoundError(
            f"Dataset manifest not found at {manifest_path}. Run `uv run vtf generate` first."
        )

    manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
    sampled = _select_stratified_sample(list(manifest.get("tasks", [])), count, seed)

    loaded_items: list[tuple[dict[str, object], TelemetryWorldState, Path, int | str]] = []
    for entry in sampled:
        task_id = str(entry["task_id"])
        ws_path = dataset_dir / "world_states" / f"{task_id}.json"
        ws = TelemetryWorldState.model_validate_json(
            ws_path.read_text(encoding="utf-8")
        )
        img_path = (dataset_dir / str(entry["image_relpath"])).resolve()
        if not img_path.is_file():
            raise FileNotFoundError(f"Missing rendered chart PNG: {img_path}")
        solver_res = solve_world_state(ws)
        loaded_items.append((entry, ws, img_path, solver_res.exact_answer))

    if dry_run:
        print(
            f"Dry-run OK: sampled {len(loaded_items)} stratified tasks "
            f"(seed={seed}); all PNGs and solver solutions verified."
        )
        return 0

    print(
        f"PulseGrid VTF Human Spot-Check: {len(loaded_items)} tasks (seed={seed}).\n"
        "Open each chart image path, inspect it visually, and type your answer.\n"
        "Type 'q' at any prompt to stop early and save partial results.\n"
    )

    recorded_rows: list[dict[str, object]] = []
    for idx, (entry, ws, img_path, expected_answer) in enumerate(loaded_items, start=1):
        print(f"[{idx}/{len(loaded_items)}] {ws.task_id} ({ws.difficulty} | {ws.task_type})")
        print(f"  Image: {img_path}")
        print(f"  Question: {entry['question']}")
        if ws.task_type == "counterfactual_peak":
            choices = ", ".join(spec.name for spec in ws.series)
            print(f"  Choices: {choices}")

        try:
            raw_guess = input("  Your answer (or 'q' to quit): ").strip()
        except EOFError:
            print("\nEOF received; stopping early and saving completed rows.")
            break

        if raw_guess.lower() in {"q", "quit", "exit"}:
            print("Stopped early by user.")
            break

        normalized_guess, agreed = _normalize_human_guess(
            raw_guess, ws, expected_answer
        )
        recorded_rows.append(
            {
                "task_id": ws.task_id,
                "difficulty": ws.difficulty,
                "task_type": ws.task_type,
                "human_answer": raw_guess if normalized_guess is None else normalized_guess,
                "solver_answer": expected_answer,
                "agreed": agreed,
            }
        )
        verdict = "MATCH" if agreed else f"MISMATCH (solver={expected_answer})"
        print(f"  Recorded: {verdict}\n")

    if not recorded_rows:
        print("No answers recorded; skipping write.")
        return 0

    resolved_out = output_path if output_path.is_absolute() else (repo_root / output_path)
    resolved_out.parent.mkdir(parents=True, exist_ok=True)
    markdown = _render_spot_check_markdown(
        rows=recorded_rows,
        seed=seed,
        completed_utc=datetime.now(timezone.utc).isoformat(),
    )
    resolved_out.write_text(markdown, encoding="utf-8")
    agreed_count = sum(1 for row in recorded_rows if bool(row["agreed"]))
    pct = round((agreed_count / len(recorded_rows)) * 100.0, 2)
    print(
        f"Saved {resolved_out}: {agreed_count}/{len(recorded_rows)} "
        f"human-vs-solver agreement ({pct:.2f}%)."
    )
    return 0


def main() -> int:
    """CLI entry point for interactive human spot-check."""
    parser = argparse.ArgumentParser(
        description="Run a 20-task interactive human spot-check against PulseGrid VTF solver truth."
    )
    parser.add_argument(
        "--repo-root",
        type=Path,
        default=DEFAULT_REPO_ROOT,
        help="Repository root containing artifacts/dataset/.",
    )
    parser.add_argument(
        "--out",
        type=Path,
        default=DEFAULT_OUTPUT_PATH,
        help="Output Markdown path.",
    )
    parser.add_argument("--count", type=int, default=20, help="Number of tasks to sample.")
    parser.add_argument("--seed", type=int, default=2026, help="Stratified sampling seed.")
    parser.add_argument(
        "--dry-run",
        action="store_true",
        help="Verify sampling, PNG paths, and solver answers without prompting on stdin.",
    )
    args = parser.parse_args()
    return run_human_spot_check(
        repo_root=args.repo_root.resolve(),
        output_path=args.out,
        count=args.count,
        seed=args.seed,
        dry_run=args.dry_run,
    )


if __name__ == "__main__":
    raise SystemExit(main())

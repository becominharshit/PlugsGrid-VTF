"""Typer command-line interface (`vtf`) for PulseGrid Visual Task Factory."""

import json
import os
from pathlib import Path
import subprocess
import sys

import typer

from pulsegrid.core.generator import generate_stratified_suite
from pulsegrid.eval.blind_audit import run_blind_audit
from pulsegrid.eval.harness import run_evaluation
from pulsegrid.eval.stats import generate_benchmark_report
from pulsegrid.render.bundle import export_verified_bundle

app = typer.Typer(
    name="vtf",
    help="PulseGrid VTF — Deterministic Visual Task Factory & VLM Evaluation CLI.",
    no_args_is_help=True,
)


def _load_dotenv_if_present() -> None:
    """Load environment variables from .env using python-dotenv or stdlib fallback."""
    env_path = Path.cwd() / ".env"
    try:
        from dotenv import load_dotenv

        load_dotenv(dotenv_path=env_path, override=False)
        return
    except ImportError:
        pass

    if not env_path.is_file():
        return

    for raw_line in env_path.read_text(encoding="utf-8").splitlines():
        line = raw_line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, value = line.split("=", 1)
        cleaned_key = key.strip()
        cleaned_value = value.strip().strip('"').strip("'")
        if cleaned_key and cleaned_key not in os.environ:
            os.environ[cleaned_key] = cleaned_value


_load_dotenv_if_present()


@app.command("generate")
def generate_cmd(
    total: int = typer.Option(
        180, "--total", min=1, help="Total number of stratified tasks to generate."
    ),
    seed: int = typer.Option(
        1000, "--seed", help="Base deterministic RNG seed for suite generation."
    ),
    out: Path = typer.Option(
        Path("artifacts/dataset"),
        "--out",
        help="Output directory for verified PNGs, world states, and manifest.json.",
    ),
) -> None:
    """Generate a stratified task suite, render verified PNGs, and export manifest.json."""
    tasks = generate_stratified_suite(base_seed=seed, total_tasks=total)
    manifest = export_verified_bundle(tasks=tasks, output_dir=out)
    typer.echo(
        f"Generated bundle at {out}: "
        f"{manifest['total_passed']}/{manifest['total_requested']} passed "
        f"({manifest['total_rejected']} rejected)."
    )


@app.command("validate")
def validate_cmd() -> None:
    """Run pytest validation suite and print mutation audit summary if present."""
    completed = subprocess.run(
        [sys.executable, "-m", "pytest", "-q"],
        check=False,
    )

    mutation_path = Path.cwd() / "artifacts" / "validation" / "mutation_report.json"
    if mutation_path.is_file():
        mut_data = json.loads(mutation_path.read_text(encoding="utf-8"))
        typer.echo(
            f"Mutation Audit Summary: {mut_data.get('killed', 0)}/"
            f"{mut_data.get('total_mutants', 0)} killed "
            f"({mut_data.get('mutation_score_pct', 0.0):.2f}%), "
            f"{mut_data.get('survived', 0)} survived."
        )
    else:
        typer.echo(
            "Mutation report not found at artifacts/validation/mutation_report.json "
            "(run `uv run python scripts/run_mutation_audit.py` to generate)."
        )

    if completed.returncode != 0:
        raise typer.Exit(code=completed.returncode)


@app.command("blind-audit")
def blind_audit_cmd(
    dataset: Path = typer.Option(
        Path("artifacts/dataset"),
        "--dataset",
        help="Directory containing verified dataset manifest.json.",
    ),
    model: str = typer.Option(
        "mock/blind",
        "--model",
        help="Model ID to evaluate without images (e.g., mock/blind, groq/...).",
    ),
    limit: int = typer.Option(
        60, "--limit", min=1, help="Maximum stratified tasks for blind text-only audit."
    ),
    cache: Path = typer.Option(
        Path("artifacts/eval_runs"),
        "--cache",
        help="Cache directory for SQLite/JSONL store and blind_audit.json.",
    ),
) -> None:
    """Run text-only blind shortcut audit (no images) and enforce <= 30% gate."""
    summary = run_blind_audit(
        dataset_dir=dataset,
        model_id=model,
        cache_dir=cache,
        limit=limit,
    )
    gate_label = "PASS" if summary["shortcut_gate_passed"] else "FAIL"
    typer.echo(
        f"Blind Audit [{model}]: {summary['total_correct']}/{summary['total_evaluated']} "
        f"({summary['blind_accuracy_pct']:.2f}%), "
        f"parse errors={summary['parse_error_count']}, "
        f"shortcut gate (<=30%): {gate_label}."
    )


@app.command("evaluate")
def evaluate_cmd(
    dataset: Path = typer.Option(
        Path("artifacts/dataset"),
        "--dataset",
        help="Directory containing verified dataset manifest.json.",
    ),
    models: str = typer.Option(
        "mock/frontier,mock/budget",
        "--models",
        help="Comma-separated list of LiteLLM or mock model identifiers.",
    ),
    cache: Path = typer.Option(
        Path("artifacts/eval_runs"),
        "--cache",
        help="Cache directory for SQLite/JSONL store and graded outputs.",
    ),
    temperature: float = typer.Option(
        0.0, "--temperature", min=0.0, max=2.0, help="Sampling temperature."
    ),
    repeats: int = typer.Option(
        1, "--repeats", min=1, help="Number of evaluation repeats per task."
    ),
    limit: int | None = typer.Option(
        None, "--limit", min=1, help="Optional cap on number of tasks to evaluate."
    ),
    mock: bool = typer.Option(
        False,
        "--mock",
        help="Force deterministic offline mock models (mock/frontier,mock/budget).",
    ),
) -> None:
    """Evaluate one or more VLMs with free-tier rate pacing and SQLite caching."""
    if mock:
        model_list = ["mock/frontier", "mock/budget"]
    else:
        model_list = [item.strip() for item in models.split(",") if item.strip()]
        if not model_list:
            raise typer.BadParameter("At least one model ID must be specified.")

    results = run_evaluation(
        dataset_dir=dataset,
        model_ids=model_list,
        cache_dir=cache,
        temperature=temperature,
        repeats=repeats,
        limit=limit,
    )
    for model_id, rows in results.items():
        total = len(rows)
        correct = sum(1 for row in rows if bool(row["is_correct"]))
        parse_errs = sum(
            1 for row in rows if str(row["failure_category"]) == "FORMAT_PARSE_ERROR"
        )
        acc_pct = (correct / total * 100.0) if total > 0 else 0.0
        typer.echo(
            f"Evaluated {model_id}: {correct}/{total} ({acc_pct:.2f}%), "
            f"parse_errors={parse_errs}."
        )


@app.command("report")
def report_cmd(
    dataset: Path = typer.Option(
        Path("artifacts/dataset"),
        "--dataset",
        help="Directory containing verified dataset manifest.json.",
    ),
    cache: Path = typer.Option(
        Path("artifacts/eval_runs"),
        "--cache",
        help="Directory containing graded_*.json and optional blind_audit.json.",
    ),
    out: Path = typer.Option(
        Path("artifacts/report.json"),
        "--out",
        help="Output path for aggregated benchmark report JSON.",
    ),
) -> None:
    """Generate statistical benchmark report with Wilson CIs, McNemar tests, and failure gallery."""
    report = generate_benchmark_report(
        dataset_dir=dataset,
        cache_dir=cache,
        output_path=out,
    )
    models_map = report.get("models", {})
    assert isinstance(models_map, dict)
    typer.echo(f"Benchmark report written to {out} ({len(models_map)} model(s)).")
    for model_id, summary in models_map.items():
        ci_low, ci_high = summary["wilson_ci_95"]
        twin_pct = summary["costume_twin_consistency"]["consistency_pct"]
        lift = summary["vision_lift_pct"]
        lift_str = f"{lift:+.2f}%" if lift is not None else "n/a"
        typer.echo(
            f"  - {model_id}: acc={summary['overall_accuracy_pct']:.2f}% "
            f"(95% CI [{ci_low:.2f}%, {ci_high:.2f}%]), "
            f"vision_lift={lift_str}, twin_consistency={twin_pct:.2f}%"
        )


if __name__ == "__main__":
    app()

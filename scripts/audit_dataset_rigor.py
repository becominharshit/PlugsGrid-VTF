"""Read-only readability margin audit and baseline comparison for PulseGrid VTF."""

from __future__ import annotations

import argparse
from collections import Counter, defaultdict
from datetime import datetime, timezone
import json
from pathlib import Path

from pulsegrid.core.schemas import TelemetryWorldState
from pulsegrid.render.sanity_verifier import check_visual_margins

DEFAULT_REPO_ROOT: Path = Path(__file__).resolve().parents[1]
TASK_TYPE_ORDER: tuple[str, ...] = (
    "curve_crossings",
    "threshold_breach",
    "counterfactual_peak",
)
DIFFICULTY_ORDER: tuple[str, ...] = ("easy", "medium", "hard")


def _pct(numerator: int, denominator: int) -> float:
    """Compute percentage rounded to two decimal places."""
    if denominator <= 0:
        return 0.0
    return round((numerator / denominator) * 100.0, 2)


def _compute_random_chance_for_task(ws: TelemetryWorldState) -> float:
    """Return theoretical uniform random-guess probability for a single world state."""
    num_steps = len(ws.time_labels)
    if ws.task_type == "curve_crossings":
        return 1.0 / float(num_steps)
    if ws.task_type == "threshold_breach":
        return 1.0 / float(num_steps + 1)
    if ws.task_type == "counterfactual_peak":
        return 1.0 / float(len(ws.series))
    raise ValueError(f"Unsupported task_type: {ws.task_type}")


def _summarize_margin_group(records: list[dict[str, object]]) -> dict[str, object]:
    """Summarize visual-margin pass/fail counts and minimum margin for a group."""
    total = len(records)
    passed = sum(1 for item in records if bool(item["passed"]))
    failed = total - passed
    min_observed = (
        round(min(float(item["min_margin"]) for item in records), 6)
        if records
        else 0.0
    )
    return {
        "total": total,
        "passed": passed,
        "failed": failed,
        "pass_rate_pct": _pct(passed, total),
        "min_observed_margin": min_observed,
    }


def _summarize_accuracy_subset(records: list[dict[str, object]]) -> dict[str, object]:
    """Compute overall and per-task-type accuracy over a subset of graded rows."""
    total = len(records)
    correct = sum(1 for row in records if bool(row["is_correct"]))
    per_task_type: dict[str, dict[str, object]] = {}
    for task_type in TASK_TYPE_ORDER:
        subset = [row for row in records if str(row["task_type"]) == task_type]
        if subset:
            sub_correct = sum(1 for row in subset if bool(row["is_correct"]))
            per_task_type[task_type] = {
                "correct": sub_correct,
                "total": len(subset),
                "accuracy_pct": _pct(sub_correct, len(subset)),
            }
    return {
        "correct": correct,
        "total": total,
        "accuracy_pct": _pct(correct, total),
        "per_task_type": per_task_type,
    }


def run_dataset_rigor_audit(
    repo_root: Path,
    min_crossing_delta: float = 3.0,
    min_threshold_margin: float = 2.0,
    min_peak_margin: float = 2.0,
) -> dict[str, object]:
    """Audit visual margins, clean-subset accuracy, and chance/majority baselines."""
    dataset_dir = repo_root / "artifacts" / "dataset"
    eval_runs_dir = repo_root / "artifacts" / "eval_runs"
    output_path = repo_root / "artifacts" / "validation" / "rigor_audit.json"

    manifest = json.loads(
        (dataset_dir / "manifest.json").read_text(encoding="utf-8")
    )
    manifest_tasks: list[dict[str, object]] = list(manifest.get("tasks", []))

    margin_records: list[dict[str, object]] = []
    margin_pass_by_id: dict[str, bool] = {}
    gt_counts_by_type: dict[str, Counter[str]] = defaultdict(Counter)
    chance_by_type: dict[str, list[float]] = defaultdict(list)

    for entry in manifest_tasks:
        task_id = str(entry["task_id"])
        ws_path = dataset_dir / "world_states" / f"{task_id}.json"
        ws = TelemetryWorldState.model_validate_json(
            ws_path.read_text(encoding="utf-8")
        )
        margin_res = check_visual_margins(
            ws,
            min_crossing_delta=min_crossing_delta,
            min_threshold_margin=min_threshold_margin,
            min_peak_margin=min_peak_margin,
        )
        passed = bool(margin_res["passed"])
        margin_pass_by_id[task_id] = passed
        margin_records.append(
            {
                "task_id": task_id,
                "task_type": ws.task_type,
                "difficulty": ws.difficulty,
                "passed": passed,
                "min_margin": float(margin_res["min_margin"]),
                "required_margin": float(margin_res["required_margin"]),
            }
        )

        exact_ans = str(entry["ground_truth"]["exact_answer"])
        gt_counts_by_type[ws.task_type][exact_ans] += 1
        chance_by_type[ws.task_type].append(_compute_random_chance_for_task(ws))

    by_task_type = {
        task_type: _summarize_margin_group(
            [rec for rec in margin_records if rec["task_type"] == task_type]
        )
        for task_type in TASK_TYPE_ORDER
    }
    by_difficulty = {
        diff: _summarize_margin_group(
            [rec for rec in margin_records if rec["difficulty"] == diff]
        )
        for diff in DIFFICULTY_ORDER
    }
    by_task_type_and_difficulty: dict[str, dict[str, dict[str, object]]] = {}
    for task_type in TASK_TYPE_ORDER:
        by_task_type_and_difficulty[task_type] = {
            diff: _summarize_margin_group(
                [
                    rec
                    for rec in margin_records
                    if rec["task_type"] == task_type and rec["difficulty"] == diff
                ]
            )
            for diff in DIFFICULTY_ORDER
        }

    failed_tasks = [
        {
            "task_id": rec["task_id"],
            "task_type": rec["task_type"],
            "difficulty": rec["difficulty"],
            "min_margin": rec["min_margin"],
            "required_margin": rec["required_margin"],
        }
        for rec in margin_records
        if not bool(rec["passed"])
    ]
    overall_margin = _summarize_margin_group(margin_records)

    model_comparisons: dict[str, dict[str, object]] = {}
    for graded_path in sorted(eval_runs_dir.glob("graded_*.json")):
        payload = json.loads(graded_path.read_text(encoding="utf-8"))
        model_id = str(payload["model_id"])
        records: list[dict[str, object]] = list(payload.get("records", []))
        clean_records = [
            row for row in records if margin_pass_by_id.get(str(row["task_id"]), False)
        ]
        failed_records = [
            row for row in records if not margin_pass_by_id.get(str(row["task_id"]), True)
        ]
        full_stats = _summarize_accuracy_subset(records)
        clean_stats = _summarize_accuracy_subset(clean_records)
        failed_stats = _summarize_accuracy_subset(failed_records)
        delta_pct = round(
            float(clean_stats["accuracy_pct"]) - float(full_stats["accuracy_pct"]),
            2,
        )
        model_comparisons[model_id] = {
            "full_dataset": full_stats,
            "margin_clean_subset": clean_stats,
            "margin_failed_subset": failed_stats,
            "delta_clean_minus_full_pct": delta_pct,
        }

    blind_path = eval_runs_dir / "blind_audit.json"
    blind_data = (
        json.loads(blind_path.read_text(encoding="utf-8"))
        if blind_path.is_file()
        else {}
    )
    blind_per_type = blind_data.get("per_task_type_blind_accuracy", {})

    per_trap_baselines: dict[str, dict[str, object]] = {}
    total_gt_tasks = len(manifest_tasks)
    total_majority_hits = 0
    all_chances: list[float] = []

    for task_type in TASK_TYPE_ORDER:
        counts = gt_counts_by_type[task_type]
        trap_total = sum(counts.values())
        majority_answer, majority_count = counts.most_common(1)[0]
        total_majority_hits += majority_count
        trap_chances = chance_by_type[task_type]
        all_chances.extend(trap_chances)
        avg_chance_pct = (
            round((sum(trap_chances) / len(trap_chances)) * 100.0, 2)
            if trap_chances
            else 0.0
        )
        blind_acc_val = blind_per_type.get(task_type)
        blind_pct = (
            round(float(blind_acc_val) * 100.0, 2)
            if blind_acc_val is not None
            else None
        )
        per_trap_baselines[task_type] = {
            "total": trap_total,
            "ground_truth_distribution": dict(sorted(counts.items())),
            "theoretical_random_chance_pct": avg_chance_pct,
            "majority_class_answer": majority_answer,
            "majority_class_count": majority_count,
            "majority_class_pct": _pct(majority_count, trap_total),
            "blind_audit_pct": blind_pct,
        }

    overall_chance_pct = (
        round((sum(all_chances) / len(all_chances)) * 100.0, 2)
        if all_chances
        else 0.0
    )
    overall_majority_pct = _pct(total_majority_hits, total_gt_tasks)
    blind_overall_pct = float(blind_data.get("blind_accuracy_pct", 0.0))

    audit_report: dict[str, object] = {
        "generated_at_utc": datetime.now(timezone.utc).isoformat(),
        "dataset_dir": "artifacts/dataset",
        "thresholds": {
            "min_crossing_delta": min_crossing_delta,
            "min_threshold_margin": min_threshold_margin,
            "min_peak_margin": min_peak_margin,
        },
        "visual_margin_audit": {
            "overall": overall_margin,
            "by_task_type": by_task_type,
            "by_difficulty": by_difficulty,
            "by_task_type_and_difficulty": by_task_type_and_difficulty,
            "failed_task_count": len(failed_tasks),
            "failed_tasks": failed_tasks,
        },
        "model_margin_clean_comparison": model_comparisons,
        "baselines_vs_blind_audit": {
            "overall": {
                "total_tasks": total_gt_tasks,
                "theoretical_random_chance_pct": overall_chance_pct,
                "majority_class_correct": total_majority_hits,
                "majority_class_pct": overall_majority_pct,
                "blind_audit_model_id": blind_data.get("model_id"),
                "blind_audit_evaluated": blind_data.get("total_evaluated"),
                "blind_audit_correct": blind_data.get("total_correct"),
                "blind_audit_pct": blind_overall_pct,
                "blind_parse_error_rate_pct": float(
                    blind_data.get("parse_error_rate_pct", 0.0)
                ),
                "blind_below_chance": bool(blind_overall_pct < overall_chance_pct),
                "blind_below_majority": bool(blind_overall_pct < overall_majority_pct),
            },
            "by_task_type": per_trap_baselines,
        },
    }

    output_path.parent.mkdir(parents=True, exist_ok=True)
    output_path.write_text(
        json.dumps(audit_report, indent=2, ensure_ascii=True) + "\n",
        encoding="utf-8",
    )
    return audit_report


def main() -> int:
    """CLI entry point for the read-only dataset rigor audit."""
    parser = argparse.ArgumentParser(
        description="Run read-only visual margin and baseline rigor audit on PulseGrid VTF artifacts."
    )
    parser.add_argument(
        "--repo-root",
        type=Path,
        default=DEFAULT_REPO_ROOT,
        help="Repository root containing artifacts/.",
    )
    args = parser.parse_args()
    report = run_dataset_rigor_audit(args.repo_root.resolve())
    overall = report["visual_margin_audit"]["overall"]
    baselines = report["baselines_vs_blind_audit"]["overall"]
    print(
        f"Rigor Audit Written: margins {overall['passed']}/{overall['total']} passed "
        f"({overall['pass_rate_pct']:.2f}%), blind={baselines['blind_audit_pct']:.2f}% "
        f"vs chance={baselines['theoretical_random_chance_pct']:.2f}% "
        f"& majority={baselines['majority_class_pct']:.2f}%."
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

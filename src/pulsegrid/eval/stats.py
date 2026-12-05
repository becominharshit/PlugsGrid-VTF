"""Statistical evaluation engine: 95% Wilson CIs, exact paired McNemar, and report builder."""

from collections import defaultdict
from datetime import datetime, timezone
import json
from pathlib import Path

from scipy.stats import binomtest
from statsmodels.stats.proportion import proportion_confint

from pulsegrid.core.schemas import FailureCategory

DIFFICULTY_TIERS: tuple[str, ...] = ("easy", "medium", "hard")
TASK_TYPES: tuple[str, ...] = (
    "curve_crossings",
    "threshold_breach",
    "counterfactual_peak",
)
MAX_FAILURE_GALLERY_ITEMS: int = 24


def compute_wilson_ci(
    k: int,
    n: int,
    alpha: float = 0.05,
) -> tuple[float, float]:
    """Compute exact Wilson score confidence interval as percentage bounds rounded to 2 decimals."""
    if n < 0:
        raise ValueError("n must be non-negative.")
    if n == 0:
        return (0.0, 0.0)
    if k < 0 or k > n:
        raise ValueError(f"k ({k}) must satisfy 0 <= k <= n ({n}).")

    low, high = proportion_confint(k, n, alpha=alpha, method="wilson")
    low_pct = round(max(0.0, min(1.0, float(low))) * 100.0, 2)
    high_pct = round(max(0.0, min(1.0, float(high))) * 100.0, 2)
    return (low_pct, high_pct)


def _index_primary_records(
    records: list[dict[str, object]],
) -> dict[str, dict[str, object]]:
    """Index primary evaluation record per task_id (preferring repeat_idx == 0)."""
    indexed: dict[str, dict[str, object]] = {}
    for rec in records:
        task_id = str(rec["task_id"])
        repeat_idx = int(rec.get("repeat_idx", 0))
        if task_id not in indexed or repeat_idx == 0:
            indexed[task_id] = rec
    return indexed


def compute_paired_mcnemar(
    records_a: list[dict[str, object]],
    records_b: list[dict[str, object]],
) -> dict[str, object]:
    """Compute exact two-sided paired McNemar test aligned strictly on shared task_ids."""
    map_a = _index_primary_records(records_a)
    map_b = _index_primary_records(records_b)
    shared_ids = sorted(set(map_a.keys()) & set(map_b.keys()))

    both_correct = 0
    both_wrong = 0
    only_a_correct = 0
    only_b_correct = 0

    for task_id in shared_ids:
        a_ok = bool(map_a[task_id]["is_correct"])
        b_ok = bool(map_b[task_id]["is_correct"])
        if a_ok and b_ok:
            both_correct += 1
        elif a_ok and not b_ok:
            only_a_correct += 1
        elif not a_ok and b_ok:
            only_b_correct += 1
        else:
            both_wrong += 1

    discordant = only_a_correct + only_b_correct
    if discordant == 0:
        p_value = 1.0
    else:
        p_value = float(
            binomtest(min(only_a_correct, only_b_correct), discordant, 0.5).pvalue
        )

    n_paired = len(shared_ids)
    acc_a_pct = (
        round(((both_correct + only_a_correct) / n_paired) * 100.0, 2)
        if n_paired > 0
        else 0.0
    )
    acc_b_pct = (
        round(((both_correct + only_b_correct) / n_paired) * 100.0, 2)
        if n_paired > 0
        else 0.0
    )

    return {
        "n_paired": n_paired,
        "both_correct": both_correct,
        "both_wrong": both_wrong,
        "only_a_correct": only_a_correct,
        "only_b_correct": only_b_correct,
        "discordant_pairs": discordant,
        "accuracy_a_pct": acc_a_pct,
        "accuracy_b_pct": acc_b_pct,
        "delta_pct": round(acc_a_pct - acc_b_pct, 2),
        "p_value": round(p_value, 6),
        "significant_at_0_05": bool(p_value < 0.05),
    }


def _compute_costume_twin_consistency(
    records: list[dict[str, object]],
) -> dict[str, object]:
    """Compute % of base vs costume_twin pairs yielding the exact same parsed answer."""
    groups: dict[str, dict[str, dict[str, object]]] = defaultdict(dict)
    for rec in records:
        group_id = rec.get("twin_group_id")
        twin_role = str(rec.get("twin_role", "base"))
        if not group_id or twin_role not in ("base", "costume_twin"):
            continue
        groups[str(group_id)][twin_role] = rec

    total_pairs = 0
    consistent_pairs = 0
    for group_id in sorted(groups.keys()):
        pair = groups[group_id]
        if "base" not in pair or "costume_twin" not in pair:
            continue
        total_pairs += 1
        ans_base = pair["base"].get("parsed_answer")
        ans_twin = pair["costume_twin"].get("parsed_answer")
        if ans_base is not None and ans_base == ans_twin:
            consistent_pairs += 1

    consistency_pct = (
        round((consistent_pairs / total_pairs) * 100.0, 2) if total_pairs > 0 else 0.0
    )
    ci_low, ci_high = compute_wilson_ci(consistent_pairs, total_pairs)
    return {
        "consistent_pairs": consistent_pairs,
        "total_pairs": total_pairs,
        "consistency_pct": consistency_pct,
        "wilson_ci_95": [ci_low, ci_high],
    }


def _summarize_model_records(
    model_id: str,
    all_records: list[dict[str, object]],
    blind_acc_pct: float | None,
) -> dict[str, object]:
    """Compute stratified accuracy, Wilson CIs, twin consistency, and separated failure taxonomy."""
    primary_map = _index_primary_records(all_records)
    primary_records = [primary_map[tid] for tid in sorted(primary_map.keys())]

    total = len(primary_records)
    correct = sum(1 for rec in primary_records if bool(rec["is_correct"]))
    parse_errors = sum(
        1
        for rec in primary_records
        if str(rec["failure_category"]) == FailureCategory.FORMAT_PARSE_ERROR.value
    )
    visual_errors = total - correct - parse_errors
    valid_format_total = total - parse_errors

    overall_acc_pct = round((correct / total) * 100.0, 2) if total > 0 else 0.0
    overall_ci = compute_wilson_ci(correct, total)
    parse_error_rate_pct = (
        round((parse_errors / total) * 100.0, 2) if total > 0 else 0.0
    )
    visual_acc_pct = (
        round((correct / valid_format_total) * 100.0, 2)
        if valid_format_total > 0
        else 0.0
    )
    vision_lift_pct = (
        round(overall_acc_pct - blind_acc_pct, 2)
        if blind_acc_pct is not None
        else None
    )

    per_difficulty: dict[str, dict[str, object]] = {}
    for tier in DIFFICULTY_TIERS:
        subset = [rec for rec in primary_records if str(rec["difficulty"]) == tier]
        sub_n = len(subset)
        sub_k = sum(1 for rec in subset if bool(rec["is_correct"]))
        sub_ci = compute_wilson_ci(sub_k, sub_n)
        per_difficulty[tier] = {
            "correct": sub_k,
            "total": sub_n,
            "accuracy_pct": round((sub_k / sub_n) * 100.0, 2) if sub_n > 0 else 0.0,
            "wilson_ci_95": [sub_ci[0], sub_ci[1]],
        }

    per_task_type: dict[str, dict[str, object]] = {}
    for task_type in TASK_TYPES:
        subset = [rec for rec in primary_records if str(rec["task_type"]) == task_type]
        sub_n = len(subset)
        sub_k = sum(1 for rec in subset if bool(rec["is_correct"]))
        sub_ci = compute_wilson_ci(sub_k, sub_n)
        per_task_type[task_type] = {
            "correct": sub_k,
            "total": sub_n,
            "accuracy_pct": round((sub_k / sub_n) * 100.0, 2) if sub_n > 0 else 0.0,
            "wilson_ci_95": [sub_ci[0], sub_ci[1]],
        }

    failure_taxonomy: dict[str, int] = {cat.value: 0 for cat in FailureCategory}
    for rec in primary_records:
        cat_name = str(rec["failure_category"])
        failure_taxonomy[cat_name] = failure_taxonomy.get(cat_name, 0) + 1

    latencies = [float(rec.get("latency_ms", 0.0)) for rec in primary_records]
    avg_latency_ms = (
        round(sum(latencies) / len(latencies), 2) if latencies else 0.0
    )

    return {
        "model_id": model_id,
        "total_tasks": total,
        "total_evaluations": len(all_records),
        "correct": correct,
        "overall_accuracy_pct": overall_acc_pct,
        "wilson_ci_95": [overall_ci[0], overall_ci[1]],
        "parse_error_count": parse_errors,
        "parse_error_rate_pct": parse_error_rate_pct,
        "visual_error_count": visual_errors,
        "visual_accuracy_excluding_parse_errors_pct": visual_acc_pct,
        "vision_lift_pct": vision_lift_pct,
        "avg_latency_ms": avg_latency_ms,
        "per_difficulty": per_difficulty,
        "per_task_type": per_task_type,
        "costume_twin_consistency": _compute_costume_twin_consistency(primary_records),
        "failure_taxonomy": failure_taxonomy,
    }


def _build_failure_gallery(
    model_records_map: dict[str, list[dict[str, object]]],
    max_items: int = MAX_FAILURE_GALLERY_ITEMS,
) -> list[dict[str, object]]:
    """Curate up to `max_items` inspectable wrong predictions balanced across models and categories."""
    buckets: dict[tuple[str, str], list[dict[str, object]]] = defaultdict(list)

    for model_id in sorted(model_records_map.keys()):
        primary_map = _index_primary_records(model_records_map[model_id])
        for task_id in sorted(primary_map.keys()):
            rec = primary_map[task_id]
            if bool(rec["is_correct"]):
                continue
            category = str(rec["failure_category"])
            buckets[(category, model_id)].append(
                {
                    "task_id": str(rec["task_id"]),
                    "model_id": model_id,
                    "image_relpath": str(rec["image_relpath"]),
                    "difficulty": str(rec["difficulty"]),
                    "task_type": str(rec["task_type"]),
                    "question": str(rec["question"]),
                    "expected_answer": rec["expected_answer"],
                    "parsed_answer": rec["parsed_answer"],
                    "failure_category": category,
                    "brief_evidence": str(rec.get("brief_evidence", "")),
                    "diagnostic_note": str(rec["diagnostic_note"]),
                }
            )

    ordered_keys = sorted(buckets.keys())
    gallery: list[dict[str, object]] = []
    cursor = 0

    while len(gallery) < max_items:
        added_this_round = False
        for key in ordered_keys:
            bucket = buckets[key]
            if cursor < len(bucket):
                gallery.append(bucket[cursor])
                added_this_round = True
                if len(gallery) >= max_items:
                    break
        if not added_this_round:
            break
        cursor += 1

    return gallery


def _load_optional_mutation_report(dataset_dir: Path) -> dict[str, object] | None:
    """Load mutation_report.json from standard artifacts/validation locations if present."""
    candidates = (
        Path.cwd() / "artifacts" / "validation" / "mutation_report.json",
        Path(dataset_dir).parent / "validation" / "mutation_report.json",
    )
    for path in candidates:
        if path.is_file():
            raw = json.loads(path.read_text(encoding="utf-8"))
            return {
                "total_mutants": raw.get("total_mutants", 0),
                "killed": raw.get("killed", 0),
                "survived": raw.get("survived", 0),
                "mutation_score_pct": raw.get("mutation_score_pct", 0.0),
                "per_file_summary": raw.get("per_file_summary", []),
                "generated_at_utc": raw.get("generated_at_utc"),
            }
    return None


def generate_benchmark_report(
    dataset_dir: Path,
    cache_dir: Path,
    output_path: Path,
) -> dict[str, object]:
    """Aggregate dataset manifest, blind audit, mutation audit, and graded VLM runs into report.json."""
    root_dataset = Path(dataset_dir)
    root_cache = Path(cache_dir)
    target_output = Path(output_path)

    manifest = json.loads((root_dataset / "manifest.json").read_text(encoding="utf-8"))

    blind_audit_path = root_cache / "blind_audit.json"
    blind_audit_summary: dict[str, object] | None = None
    blind_acc_pct: float | None = None
    if blind_audit_path.is_file():
        blind_raw = json.loads(blind_audit_path.read_text(encoding="utf-8"))
        blind_acc_pct = round(float(blind_raw["blind_accuracy"]) * 100.0, 2)
        blind_audit_summary = {
            "model_id": blind_raw.get("model_id"),
            "total_evaluated": blind_raw.get("total_evaluated"),
            "total_correct": blind_raw.get("total_correct"),
            "blind_accuracy": blind_raw.get("blind_accuracy"),
            "blind_accuracy_pct": blind_acc_pct,
            "parse_error_rate": blind_raw.get("parse_error_rate"),
            "per_task_type_blind_accuracy": blind_raw.get(
                "per_task_type_blind_accuracy", {}
            ),
            "shortcut_gate_passed": blind_raw.get("shortcut_gate_passed"),
        }

    mutation_summary = _load_optional_mutation_report(root_dataset)

    model_records_map: dict[str, list[dict[str, object]]] = {}
    for graded_file in sorted(root_cache.glob("graded_*.json")):
        payload = json.loads(graded_file.read_text(encoding="utf-8"))
        if isinstance(payload, dict) and "records" in payload:
            model_id = str(payload["model_id"])
            records = list(payload["records"])
        elif isinstance(payload, list) and payload:
            model_id = str(payload[0]["model_id"])
            records = payload
        else:
            continue
        model_records_map[model_id] = records

    sorted_model_ids = sorted(model_records_map.keys())
    model_summaries: dict[str, dict[str, object]] = {}
    for model_id in sorted_model_ids:
        model_summaries[model_id] = _summarize_model_records(
            model_id=model_id,
            all_records=model_records_map[model_id],
            blind_acc_pct=blind_acc_pct,
        )

    pairwise_mcnemar: list[dict[str, object]] = []
    for idx_a in range(len(sorted_model_ids)):
        for idx_b in range(idx_a + 1, len(sorted_model_ids)):
            model_a = sorted_model_ids[idx_a]
            model_b = sorted_model_ids[idx_b]
            mcnemar = compute_paired_mcnemar(
                model_records_map[model_a],
                model_records_map[model_b],
            )
            pairwise_mcnemar.append(
                {
                    "model_a": model_a,
                    "model_b": model_b,
                    **mcnemar,
                }
            )

    failure_gallery = _build_failure_gallery(
        model_records_map, max_items=MAX_FAILURE_GALLERY_ITEMS
    )

    report: dict[str, object] = {
        "generated_at_utc": datetime.now(timezone.utc).isoformat(),
        "dataset_summary": {
            "total_requested": manifest.get("total_requested", 0),
            "total_passed": manifest.get("total_passed", 0),
            "total_rejected": manifest.get("total_rejected", 0),
        },
        "blind_audit": blind_audit_summary,
        "mutation_audit": mutation_summary,
        "models": model_summaries,
        "pairwise_mcnemar": pairwise_mcnemar,
        "failure_gallery": failure_gallery,
    }

    target_output.parent.mkdir(parents=True, exist_ok=True)
    target_output.write_text(
        json.dumps(report, indent=2, ensure_ascii=True) + "\n",
        encoding="utf-8",
    )

    return report

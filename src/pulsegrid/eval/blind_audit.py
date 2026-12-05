"""Blind text-only shortcut audit verifying visual grounding is required."""

from collections import defaultdict
from datetime import datetime, timezone
import json
from pathlib import Path

from pulsegrid.core.grader import grade_response
from pulsegrid.core.schemas import FailureCategory, TaskRecord
from pulsegrid.eval.cache import EvalCache
from pulsegrid.eval.harness import (
    DEFAULT_SYSTEM_PROMPT,
    build_prompt_hash,
    call_vlm_single,
    extract_brief_evidence,
    load_manifest_tasks,
)

BLIND_IMAGE_SENTINEL: str = "BLIND_NO_IMAGE"
SHORTCUT_GATE_MAX_ACCURACY: float = 0.30


def _select_stratified_subset(
    manifest_pairs: list[tuple[dict[str, object], TaskRecord]],
    limit: int,
) -> list[tuple[dict[str, object], TaskRecord]]:
    """Select up to `limit` tasks round-robin across (task_type, difficulty) strata."""
    if limit >= len(manifest_pairs):
        return list(manifest_pairs)

    buckets: dict[tuple[str, str], list[tuple[dict[str, object], TaskRecord]]] = (
        defaultdict(list)
    )
    for pair in manifest_pairs:
        ws = pair[1].world_state
        buckets[(ws.task_type, ws.difficulty)].append(pair)

    ordered_keys = sorted(buckets.keys())
    selected: list[tuple[dict[str, object], TaskRecord]] = []
    cursor = 0

    while len(selected) < limit:
        added_this_round = False
        for key in ordered_keys:
            bucket = buckets[key]
            if cursor < len(bucket):
                selected.append(bucket[cursor])
                added_this_round = True
                if len(selected) >= limit:
                    break
        if not added_this_round:
            break
        cursor += 1

    return selected


def run_blind_audit(
    dataset_dir: Path,
    model_id: str,
    cache_dir: Path,
    limit: int = 60,
) -> dict[str, object]:
    """Evaluate a model with image_path=None to verify zero text-only shortcut leakage."""
    if limit < 1:
        raise ValueError("limit must be at least 1.")

    root_dataset = Path(dataset_dir)
    root_cache = Path(cache_dir)
    root_cache.mkdir(parents=True, exist_ok=True)

    _, manifest_pairs = load_manifest_tasks(root_dataset)
    selected_pairs = _select_stratified_subset(manifest_pairs, limit)

    cache = EvalCache(
        db_path=root_cache / "eval_cache.sqlite",
        jsonl_path=root_cache / "eval_cache.jsonl",
    )

    records: list[dict[str, object]] = []
    per_type_counts: dict[str, list[int]] = defaultdict(lambda: [0, 0])
    failure_taxonomy: dict[str, int] = {cat.value: 0 for cat in FailureCategory}

    total_correct = 0
    parse_error_count = 0
    total_selected = len(selected_pairs)
    is_remote = not model_id.startswith("mock/")

    for idx, (entry, task) in enumerate(selected_pairs, start=1):
        ws = task.world_state
        prompt_hash = build_prompt_hash(DEFAULT_SYSTEM_PROMPT, task.question)

        cached = cache.get(
            task_id=ws.task_id,
            model_id=model_id,
            prompt_hash=prompt_hash,
            image_sha256=BLIND_IMAGE_SENTINEL,
            temperature=0.0,
            repeat_idx=0,
        )

        if cached is not None:
            raw_response = str(cached["raw_response"])
            latency_ms = float(cached["latency_ms"])
            utc_timestamp = str(cached["utc_timestamp"])
            cache_hit = True
        else:
            raw_response, latency_ms = call_vlm_single(
                model_id=model_id,
                question=task.question,
                image_path=None,
                temperature=0.0,
                mock_seed=(ws.seed * 2027),
                expected_answer=task.ground_truth.exact_answer,
                task_type=ws.task_type,
                difficulty=ws.difficulty,
            )
            utc_timestamp = datetime.now(timezone.utc).isoformat()
            cache.put(
                task_id=ws.task_id,
                model_id=model_id,
                prompt_hash=prompt_hash,
                image_sha256=BLIND_IMAGE_SENTINEL,
                temperature=0.0,
                repeat_idx=0,
                raw_response=raw_response,
                latency_ms=latency_ms,
                utc_timestamp=utc_timestamp,
            )
            cache_hit = False

        grade = grade_response(task, raw_response)
        if is_remote and (not cache_hit or idx % 10 == 0 or idx == total_selected):
            tag = "cache" if cache_hit else f"{latency_ms / 1000.0:.2f}s"
            status = "OK" if grade.is_correct else grade.failure_category.value
            print(
                f"[blind {idx}/{total_selected}] {model_id} {ws.task_id}: {status} ({tag})",
                flush=True,
            )
        failure_taxonomy[grade.failure_category.value] = (
            failure_taxonomy.get(grade.failure_category.value, 0) + 1
        )

        per_type_counts[ws.task_type][1] += 1
        if grade.is_correct:
            total_correct += 1
            per_type_counts[ws.task_type][0] += 1
        elif grade.failure_category is FailureCategory.FORMAT_PARSE_ERROR:
            parse_error_count += 1

        records.append(
            {
                "task_id": ws.task_id,
                "model_id": model_id,
                "difficulty": ws.difficulty,
                "task_type": ws.task_type,
                "theme": ws.theme,
                "question": task.question,
                "expected_answer": grade.expected_answer,
                "parsed_answer": grade.parsed_answer,
                "is_correct": grade.is_correct,
                "failure_category": grade.failure_category.value,
                "diagnostic_note": grade.diagnostic_note,
                "brief_evidence": extract_brief_evidence(raw_response),
                "latency_ms": latency_ms,
                "utc_timestamp": utc_timestamp,
                "cache_hit": cache_hit,
                "image_relpath": str(entry["image_relpath"]),
            }
        )

    total_evaluated = len(records)
    blind_accuracy = (
        round(total_correct / total_evaluated, 4) if total_evaluated > 0 else 0.0
    )
    parse_error_rate = (
        round(parse_error_count / total_evaluated, 4) if total_evaluated > 0 else 0.0
    )

    per_task_type_blind_accuracy: dict[str, float] = {}
    for task_type in sorted(per_type_counts.keys()):
        hits, count = per_type_counts[task_type]
        per_task_type_blind_accuracy[task_type] = (
            round(hits / count, 4) if count > 0 else 0.0
        )

    summary: dict[str, object] = {
        "generated_at_utc": datetime.now(timezone.utc).isoformat(),
        "model_id": model_id,
        "total_evaluated": total_evaluated,
        "total_correct": total_correct,
        "blind_accuracy": blind_accuracy,
        "blind_accuracy_pct": round(blind_accuracy * 100.0, 2),
        "parse_error_count": parse_error_count,
        "parse_error_rate": parse_error_rate,
        "parse_error_rate_pct": round(parse_error_rate * 100.0, 2),
        "per_task_type_blind_accuracy": per_task_type_blind_accuracy,
        "failure_taxonomy": failure_taxonomy,
        "shortcut_gate_threshold": SHORTCUT_GATE_MAX_ACCURACY,
        "shortcut_gate_passed": bool(blind_accuracy <= SHORTCUT_GATE_MAX_ACCURACY),
        "records": records,
    }

    output_path = root_cache / "blind_audit.json"
    output_path.write_text(
        json.dumps(summary, indent=2, ensure_ascii=True) + "\n",
        encoding="utf-8",
    )

    return summary

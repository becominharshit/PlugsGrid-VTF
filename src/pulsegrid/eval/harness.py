"""Free-tier rate-limited multi-VLM evaluation harness and deterministic mock simulator."""

import base64
from datetime import datetime, timezone
import hashlib
import json
import os
from pathlib import Path
import random
import re
import time

from tenacity import (
    RetryCallState,
    retry,
    retry_if_exception,
    stop_after_attempt,
    wait_exponential,
)

from pulsegrid.core.grader import _parse_vlm_output, grade_response
from pulsegrid.core.schemas import SolverResult, TaskRecord, TelemetryWorldState
from pulsegrid.eval.cache import EvalCache

DEFAULT_SYSTEM_PROMPT: str = (
    "You are an expert clinical and industrial telemetry chart inspector. "
    "Examine the visual evidence carefully and reply with ONLY a single valid JSON object "
    "matching this exact schema: "
    '{"answer": <int or string>, "brief_evidence": "<1 short sentence>"}. '
    "Do not include any markdown fences, explanations, or prose outside the JSON object."
)

PROVIDER_MIN_DELAY_SECONDS: dict[str, float] = {
    "gemini": 4.5,
    "groq": 14.8,
    "openrouter": 3.5,
    "ollama": 0.0,
    "mock": 0.0,
}

DEFAULT_REMOTE_DELAY_SECONDS: float = 1.5
DEFAULT_REQUEST_TIMEOUT_SECONDS: float = 60.0
DEFAULT_MAX_TOKENS: int = 256
GEMINI_THINKING_MAX_TOKENS: int = 2048
_PROVIDER_LAST_CALL_MONOTONIC: dict[str, float] = {}

_NON_RETRYABLE_ERROR_TOKENS: tuple[str, ...] = (
    "unsupportedparams",
    "badrequest",
    "authentication",
    "permissiondenied",
    "notfound",
    "unprocessableentity",
    "invalidrequest",
)

_DAILY_QUOTA_TOKENS: tuple[str, ...] = (
    "perday",
    "per_day",
    "daily",
    "limit: 0",
)

_MOCK_SENSORS: tuple[str, ...] = (
    "Sensor-A",
    "Sensor-B",
    "Sensor-C",
    "Sensor-D",
    "Sensor-E",
)

_RETRYABLE_TOKENS: tuple[str, ...] = (
    "429",
    "rate limit",
    "ratelimit",
    "too many requests",
    "quota",
    "resource exhausted",
    "temporarily unavailable",
    "service unavailable",
    "timeout",
    "connection reset",
)


def sanitize_model_name(model_id: str) -> str:
    """Convert a provider/model identifier into a safe portable filename token."""
    cleaned = re.sub(r"[^A-Za-z0-9._-]+", "_", model_id.strip())
    cleaned = cleaned.strip("._-")
    if not cleaned:
        raise ValueError(f"Cannot derive safe filename from model_id '{model_id}'.")
    return cleaned


def build_prompt_hash(system_prompt: str, question: str) -> str:
    """Compute a deterministic canonical SHA-256 hex digest for (system_prompt, question)."""
    payload = json.dumps(
        {"system_prompt": system_prompt, "question": question},
        sort_keys=True,
        separators=(",", ":"),
        ensure_ascii=True,
    )
    return hashlib.sha256(payload.encode("utf-8")).hexdigest()


def _get_provider_name(model_id: str) -> str:
    """Extract normalized provider prefix from a LiteLLM model identifier."""
    if "/" not in model_id:
        return "default"
    return model_id.split("/", 1)[0].strip().lower()


def _get_min_delay_seconds(model_id: str) -> float:
    """Return configured free-tier pacing delay for the model's provider."""
    provider = _get_provider_name(model_id)
    return PROVIDER_MIN_DELAY_SECONDS.get(provider, DEFAULT_REMOTE_DELAY_SECONDS)


def _pace_provider_call(model_id: str) -> None:
    """Sleep as needed to enforce per-provider free-tier request pacing."""
    provider = _get_provider_name(model_id)
    min_delay = _get_min_delay_seconds(model_id)
    if min_delay <= 0.0:
        return

    now = time.monotonic()
    last_call = _PROVIDER_LAST_CALL_MONOTONIC.get(provider)
    if last_call is not None:
        elapsed = now - last_call
        remaining = min_delay - elapsed
        if remaining > 0.0:
            time.sleep(remaining)
    _PROVIDER_LAST_CALL_MONOTONIC[provider] = time.monotonic()


def _is_retryable_vlm_error(exc: BaseException) -> bool:
    """Return True when an exception indicates HTTP 429 rate limiting or transient failure."""
    exc_name = type(exc).__name__.lower()
    if any(token in exc_name for token in _NON_RETRYABLE_ERROR_TOKENS):
        return False
    message = str(exc).lower()
    if any(token in message for token in _DAILY_QUOTA_TOKENS):
        return False
    if any(
        token in exc_name
        for token in (
            "ratelimit",
            "timeout",
            "serviceunavailable",
            "apiconnection",
            "internalservererror",
        )
    ):
        return True
    status_code = getattr(exc, "status_code", None)
    if status_code in (408, 429, 500, 502, 503, 504):
        return True
    return any(token in message for token in _RETRYABLE_TOKENS)


def _log_retry_attempt(retry_state: RetryCallState) -> None:
    """Emit a flushed progress line before Tenacity sleeps for a retry."""
    exc = retry_state.outcome.exception() if retry_state.outcome else None
    sleep_sec = retry_state.next_action.sleep if retry_state.next_action else 0.0
    exc_label = type(exc).__name__ if exc is not None else "Error"
    print(
        f"  [retry {retry_state.attempt_number}] {exc_label} — sleeping {sleep_sec:.1f}s...",
        flush=True,
    )


def _mock_accuracy_profile(
    model_id: str,
    difficulty: str | None,
    is_blind: bool,
) -> tuple[float, float]:
    """Return (target_accuracy, parse_error_prob) for deterministic offline simulation."""
    if is_blind or model_id == "mock/blind":
        return (0.12, 0.04)

    tier = (difficulty or "medium").lower()
    if model_id == "mock/frontier":
        accuracy_map = {"easy": 0.85, "medium": 0.74, "hard": 0.62}
        return (accuracy_map.get(tier, 0.74), 0.015)

    if model_id == "mock/budget":
        accuracy_map = {"easy": 0.72, "medium": 0.56, "hard": 0.40}
        return (accuracy_map.get(tier, 0.56), 0.04)

    accuracy_map = {"easy": 0.78, "medium": 0.65, "hard": 0.50}
    return (accuracy_map.get(tier, 0.65), 0.025)


def _simulate_mock_vlm(
    model_id: str,
    question: str,
    image_path: Path | None,
    temperature: float,
    mock_seed: int,
    expected_answer: int | str | None,
    task_type: str | None,
    difficulty: str | None,
) -> tuple[str, float]:
    """Deterministically simulate a VLM response using an isolated local RNG."""
    is_blind = image_path is None or model_id == "mock/blind"
    seed_material = json.dumps(
        {
            "model_id": model_id,
            "mock_seed": int(mock_seed),
            "question": question,
            "image_name": image_path.name if image_path is not None else "BLIND",
            "temperature": round(float(temperature), 6),
        },
        sort_keys=True,
        separators=(",", ":"),
        ensure_ascii=True,
    )
    digest_int = int.from_bytes(
        hashlib.sha256(seed_material.encode("utf-8")).digest()[:8], "big"
    )
    rng = random.Random(digest_int)

    target_acc, parse_err_prob = _mock_accuracy_profile(model_id, difficulty, is_blind)
    latency_ms = round(rng.uniform(35.0, 140.0), 2)

    roll = rng.random()
    if roll < parse_err_prob:
        return ('{"answer": 2, "brief_evidence": "truncated_json_output', latency_ms)

    is_correct_roll = rng.random() < target_acc
    if expected_answer is None:
        guessed_answer: int | str = (
            rng.choice(_MOCK_SENSORS)
            if task_type == "counterfactual_peak"
            else rng.randint(0, 5)
        )
        payload = {
            "answer": guessed_answer,
            "brief_evidence": "Estimated from available prompt context.",
        }
        return (json.dumps(payload, ensure_ascii=True), latency_ms)

    if is_correct_roll:
        evidence = (
            "Guessed without image input."
            if is_blind
            else f"Observed plotted curves matching exact answer {expected_answer}."
        )
        payload = {"answer": expected_answer, "brief_evidence": evidence}
        return (json.dumps(payload, ensure_ascii=True), latency_ms)

    if isinstance(expected_answer, int) and not isinstance(expected_answer, bool):
        if rng.random() < 0.45:
            delta = rng.choice([-1, 1])
            wrong_int = max(0, expected_answer + delta)
            if wrong_int == expected_answer:
                wrong_int = expected_answer + 1
            evidence = "Counted adjacent trajectory markers with minor offset."
        else:
            delta = rng.choice([-2, 2, 3])
            wrong_int = max(0, expected_answer + delta)
            if abs(wrong_int - expected_answer) < 2:
                wrong_int = expected_answer + 2
            evidence = "Miscounted multi-series intersections or threshold conditions."
        payload = {"answer": wrong_int, "brief_evidence": evidence}
        return (json.dumps(payload, ensure_ascii=True), latency_ms)

    wrong_candidates = [
        name for name in _MOCK_SENSORS if name != str(expected_answer)
    ]
    wrong_str = rng.choice(wrong_candidates)
    evidence = (
        f"Selected {wrong_str} based on salient color/label cue rather than numeric peak."
    )
    payload = {"answer": wrong_str, "brief_evidence": evidence}
    return (json.dumps(payload, ensure_ascii=True), latency_ms)


def _extract_completion_text(response: object) -> str:
    """Safely extract message content text from a LiteLLM completion response."""
    choices = getattr(response, "choices", None)
    if not choices:
        return ""
    message = getattr(choices[0], "message", None)
    if message is None:
        return ""
    content = getattr(message, "content", "")
    if content is None:
        return ""
    if isinstance(content, str):
        return content
    if isinstance(content, list):
        parts: list[str] = []
        for item in content:
            if isinstance(item, dict) and isinstance(item.get("text"), str):
                parts.append(item["text"])
            elif isinstance(item, str):
                parts.append(item)
        return "\n".join(parts)
    return str(content)


def _build_litellm_messages(
    question: str,
    image_path: Path | None,
    system_prompt: str = DEFAULT_SYSTEM_PROMPT,
) -> list[dict[str, object]]:
    """Build OpenAI-compatible multimodal or text-only chat messages for LiteLLM."""
    if image_path is None:
        user_content: object = question
    else:
        encoded = base64.b64encode(image_path.read_bytes()).decode("ascii")
        user_content = [
            {"type": "text", "text": question},
            {
                "type": "image_url",
                "image_url": {"url": f"data:image/png;base64,{encoded}"},
            },
        ]

    return [
        {"role": "system", "content": system_prompt},
        {"role": "user", "content": user_content},
    ]


@retry(
    retry=retry_if_exception(_is_retryable_vlm_error),
    wait=wait_exponential(multiplier=2.0, min=4.0, max=60.0),
    stop=stop_after_attempt(6),
    before_sleep=_log_retry_attempt,
    reraise=True,
)
def _invoke_litellm_with_retry(
    model_id: str,
    messages: list[dict[str, object]],
    temperature: float,
) -> tuple[str, float]:
    """Call litellm.completion with free-tier pacing, timeout, and exponential backoff."""
    os.environ.setdefault("LITELLM_LOCAL_MODEL_COST_MAP", "True")
    import litellm

    litellm.drop_params = True
    _pace_provider_call(model_id)
    start = time.perf_counter()
    provider = _get_provider_name(model_id)
    max_tokens = (
        GEMINI_THINKING_MAX_TOKENS if provider == "gemini" else DEFAULT_MAX_TOKENS
    )
    completion_kwargs: dict[str, object] = {
        "model": model_id,
        "messages": messages,
        "temperature": float(temperature),
        "response_format": {"type": "json_object"},
        "max_tokens": max_tokens,
        "timeout": DEFAULT_REQUEST_TIMEOUT_SECONDS,
        "drop_params": True,
    }
    if provider == "gemini":
        completion_kwargs["reasoning_effort"] = "low"

    response = litellm.completion(**completion_kwargs)
    latency_ms = round((time.perf_counter() - start) * 1000.0, 2)
    return (_extract_completion_text(response), latency_ms)


def call_vlm_single(
    model_id: str,
    question: str,
    image_path: Path | None,
    temperature: float = 0.0,
    mock_seed: int = 0,
    expected_answer: int | str | None = None,
    task_type: str | None = None,
    difficulty: str | None = None,
) -> tuple[str, float]:
    """Invoke either deterministic offline mock VLM or a free-tier LiteLLM provider."""
    if model_id.startswith("mock/"):
        return _simulate_mock_vlm(
            model_id=model_id,
            question=question,
            image_path=image_path,
            temperature=temperature,
            mock_seed=mock_seed,
            expected_answer=expected_answer,
            task_type=task_type,
            difficulty=difficulty,
        )

    messages = _build_litellm_messages(
        question=question,
        image_path=image_path,
        system_prompt=DEFAULT_SYSTEM_PROMPT,
    )
    return _invoke_litellm_with_retry(
        model_id=model_id,
        messages=messages,
        temperature=temperature,
    )


def load_manifest_tasks(
    dataset_dir: Path,
) -> tuple[dict[str, object], list[tuple[dict[str, object], TaskRecord]]]:
    """Load dataset manifest.json and reconstruct strict TaskRecord objects from disk."""
    root = Path(dataset_dir)
    manifest_path = root / "manifest.json"
    manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
    raw_entries = manifest.get("tasks", [])

    reconstructed: list[tuple[dict[str, object], TaskRecord]] = []
    for entry in raw_entries:
        task_id = str(entry["task_id"])
        ws_path = root / "world_states" / f"{task_id}.json"
        ws = TelemetryWorldState.model_validate_json(ws_path.read_text(encoding="utf-8"))
        ground_truth = SolverResult.model_validate(entry["ground_truth"])
        allowed_choices: list[str] | None = (
            [spec.name for spec in ws.series]
            if ws.task_type == "counterfactual_peak"
            else None
        )
        task_record = TaskRecord(
            world_state=ws,
            question=str(entry["question"]),
            allowed_choices=allowed_choices,
            ground_truth=ground_truth,
            world_state_sha256=str(entry["world_state_sha256"]),
        )
        reconstructed.append((entry, task_record))

    return manifest, reconstructed


def extract_brief_evidence(raw_response: str) -> str:
    """Extract brief_evidence from a raw VLM response if parseable, else return empty string."""
    parsed, _ = _parse_vlm_output(raw_response)
    if parsed is None:
        return ""
    return parsed.brief_evidence


def run_evaluation(
    dataset_dir: Path,
    model_ids: list[str],
    cache_dir: Path,
    temperature: float = 0.0,
    repeats: int = 1,
    limit: int | None = None,
) -> dict[str, list[dict[str, object]]]:
    """Evaluate one or more VLMs over a verified dataset bundle with crash-safe caching."""
    if repeats < 1:
        raise ValueError("repeats must be at least 1.")

    root_dataset = Path(dataset_dir)
    root_cache = Path(cache_dir)
    root_cache.mkdir(parents=True, exist_ok=True)

    _, manifest_pairs = load_manifest_tasks(root_dataset)
    if limit is not None:
        if limit < 1:
            raise ValueError("limit must be at least 1 when provided.")
        manifest_pairs = manifest_pairs[:limit]

    cache = EvalCache(
        db_path=root_cache / "eval_cache.sqlite",
        jsonl_path=root_cache / "eval_cache.jsonl",
    )

    all_results: dict[str, list[dict[str, object]]] = {}

    for model_id in model_ids:
        graded_rows: list[dict[str, object]] = []
        total_steps = repeats * len(manifest_pairs)
        step_idx = 0
        is_remote = not model_id.startswith("mock/")
        for repeat_idx in range(repeats):
            for entry, task in manifest_pairs:
                step_idx += 1
                ws = task.world_state
                image_relpath = str(entry["image_relpath"])
                image_path = root_dataset / image_relpath
                image_sha256 = str(entry["image_sha256"])
                prompt_hash = build_prompt_hash(DEFAULT_SYSTEM_PROMPT, task.question)

                cached = cache.get(
                    task_id=ws.task_id,
                    model_id=model_id,
                    prompt_hash=prompt_hash,
                    image_sha256=image_sha256,
                    temperature=temperature,
                    repeat_idx=repeat_idx,
                )

                if cached is not None:
                    raw_response = str(cached["raw_response"])
                    latency_ms = float(cached["latency_ms"])
                    utc_timestamp = str(cached["utc_timestamp"])
                    cache_hit = True
                else:
                    mock_seed = (ws.seed * 1009) + repeat_idx
                    raw_response, latency_ms = call_vlm_single(
                        model_id=model_id,
                        question=task.question,
                        image_path=image_path,
                        temperature=temperature,
                        mock_seed=mock_seed,
                        expected_answer=task.ground_truth.exact_answer,
                        task_type=ws.task_type,
                        difficulty=ws.difficulty,
                    )
                    utc_timestamp = datetime.now(timezone.utc).isoformat()
                    cache.put(
                        task_id=ws.task_id,
                        model_id=model_id,
                        prompt_hash=prompt_hash,
                        image_sha256=image_sha256,
                        temperature=temperature,
                        repeat_idx=repeat_idx,
                        raw_response=raw_response,
                        latency_ms=latency_ms,
                        utc_timestamp=utc_timestamp,
                    )
                    cache_hit = False

                grade = grade_response(task, raw_response)
                if is_remote and (not cache_hit or step_idx % 20 == 0 or step_idx == total_steps):
                    tag = "cache" if cache_hit else f"{latency_ms / 1000.0:.2f}s"
                    status = "OK" if grade.is_correct else grade.failure_category.value
                    print(
                        f"[{step_idx}/{total_steps}] {model_id} {ws.task_id}: {status} ({tag})",
                        flush=True,
                    )
                graded_rows.append(
                    {
                        "task_id": ws.task_id,
                        "model_id": model_id,
                        "repeat_idx": repeat_idx,
                        "temperature": round(float(temperature), 6),
                        "seed": ws.seed,
                        "difficulty": ws.difficulty,
                        "task_type": ws.task_type,
                        "theme": ws.theme,
                        "twin_group_id": ws.twin_group_id,
                        "twin_role": ws.twin_role,
                        "image_relpath": image_relpath,
                        "image_sha256": image_sha256,
                        "world_state_sha256": task.world_state_sha256,
                        "question": task.question,
                        "expected_answer": grade.expected_answer,
                        "parsed_answer": grade.parsed_answer,
                        "is_correct": grade.is_correct,
                        "failure_category": grade.failure_category.value,
                        "diagnostic_note": grade.diagnostic_note,
                        "brief_evidence": extract_brief_evidence(raw_response),
                        "raw_response": raw_response,
                        "latency_ms": latency_ms,
                        "utc_timestamp": utc_timestamp,
                        "cache_hit": cache_hit,
                    }
                )

        safe_name = sanitize_model_name(model_id)
        graded_path = root_cache / f"graded_{safe_name}.json"
        graded_payload = {
            "model_id": model_id,
            "temperature": round(float(temperature), 6),
            "repeats": repeats,
            "total_records": len(graded_rows),
            "records": graded_rows,
        }
        graded_path.write_text(
            json.dumps(graded_payload, indent=2, ensure_ascii=True) + "\n",
            encoding="utf-8",
        )
        all_results[model_id] = graded_rows

    return all_results

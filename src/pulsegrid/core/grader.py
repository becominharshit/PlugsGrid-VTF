"""Deterministic parser, normalizer, and diagnostic grader for PulseGrid VTF."""

import json
import re

from pydantic import ValidationError

from pulsegrid.core.schemas import (
    FailureCategory,
    GradeResult,
    SeriesSpec,
    TaskRecord,
    VLMOutputSchema,
)

ALARM_RED_HEX = "#d93025"
ALARM_LABEL_KEYWORDS: tuple[str, ...] = ("critical", "alert", "alarm", "danger")
INTEGER_PATTERN = re.compile(r"^[+-]?\d+$")
FENCED_BLOCK_PATTERN = re.compile(r"```(?:json)?\s*([\s\S]*?)```", re.IGNORECASE)
LEGEND_SUFFIX_PATTERN = re.compile(r"\s*(?:\([^)]*\)|:.*)\s*$")


def _extract_balanced_json_objects(text: str) -> list[str]:
    """Extract balanced top-level JSON object substrings respecting string literals."""
    candidates: list[str] = []
    depth = 0
    start_index: int | None = None
    in_string = False
    escape_next = False

    for index, char in enumerate(text):
        if escape_next:
            escape_next = False
            continue
        if char == "\\" and in_string:
            escape_next = True
            continue
        if char == '"':
            in_string = not in_string
            continue
        if in_string:
            continue

        if char == "{":
            if depth == 0:
                start_index = index
            depth += 1
        elif char == "}":
            if depth > 0:
                depth -= 1
                if depth == 0 and start_index is not None:
                    candidates.append(text[start_index : index + 1])
                    start_index = None

    return candidates


def _parse_vlm_output(
    raw_output: str | dict[str, object] | VLMOutputSchema | None,
) -> tuple[VLMOutputSchema | None, str | None]:
    """Strictly parse raw VLM output into VLMOutputSchema with safe JSON extraction."""
    if raw_output is None:
        return None, "Model output was None."

    if isinstance(raw_output, VLMOutputSchema):
        return raw_output, None

    if isinstance(raw_output, dict):
        try:
            return VLMOutputSchema.model_validate(raw_output), None
        except ValidationError as exc:
            return None, f"Dict failed VLMOutputSchema validation: {exc.error_count()} error(s)."

    if not isinstance(raw_output, str):
        return None, f"Unsupported raw_output type: {type(raw_output).__name__}."

    stripped = raw_output.strip()
    if not stripped:
        return None, "Model output string was empty."

    try:
        return VLMOutputSchema.model_validate_json(stripped), None
    except ValidationError:
        pass

    for match in FENCED_BLOCK_PATTERN.finditer(stripped):
        fenced_payload = match.group(1).strip()
        if not fenced_payload:
            continue
        try:
            return VLMOutputSchema.model_validate_json(fenced_payload), None
        except ValidationError:
            continue

    for candidate in _extract_balanced_json_objects(stripped):
        try:
            decoded = json.loads(candidate)
        except json.JSONDecodeError:
            continue
        if not isinstance(decoded, dict):
            continue
        try:
            return VLMOutputSchema.model_validate(decoded), None
        except ValidationError:
            continue

    return None, "Failed to extract valid VLMOutputSchema JSON from response text."


def _normalize_answer(
    raw_answer: int | str,
    task: TaskRecord,
) -> tuple[int | str | None, str | None]:
    """Normalize parsed answer against the task's expected answer type and choices."""
    expected_type = task.ground_truth.answer_type

    if expected_type == "int":
        if isinstance(raw_answer, bool):
            return None, "Boolean value is not a valid integer answer."
        if isinstance(raw_answer, int):
            return raw_answer, None
        if isinstance(raw_answer, str):
            trimmed = raw_answer.strip()
            if INTEGER_PATTERN.fullmatch(trimmed):
                return int(trimmed), None
            return None, f"String answer '{trimmed}' is not a valid integer."
        return None, "Non-integer answer provided for integer task."

    if expected_type == "str":
        if not isinstance(raw_answer, str):
            return None, "Expected string sensor name, received non-string answer."
        trimmed = raw_answer.strip()
        if not trimmed:
            return None, "String answer was empty after stripping whitespace."

        valid_names = (
            task.allowed_choices
            if task.allowed_choices is not None
            else [spec.name for spec in task.world_state.series]
        )
        candidate = LEGEND_SUFFIX_PATTERN.sub("", trimmed).strip()
        for name in valid_names:
            if candidate.lower() == name.lower():
                return name, None
        return trimmed, None

    return None, f"Unsupported expected answer_type: {expected_type}."


def _find_series_by_name(
    series_list: list[SeriesSpec],
    candidate_name: str,
) -> SeriesSpec | None:
    """Locate a SeriesSpec matching candidate_name case-insensitively."""
    lowered = candidate_name.lower()
    for spec in series_list:
        if spec.name.lower() == lowered:
            return spec
    return None


def _is_language_prior_trap(spec: SeriesSpec) -> bool:
    """Return True if the selected non-winning series exhibits red or alarm-label bias."""
    if spec.color_hex.lower() == ALARM_RED_HEX:
        return True
    label_lower = spec.semantic_label.lower()
    for keyword in ALARM_LABEL_KEYWORDS:
        if keyword in label_lower:
            return True
    return False


def _classify_failure(
    task: TaskRecord,
    parsed_answer: int | str,
    expected_answer: int | str,
) -> tuple[FailureCategory, str]:
    """Classify an incorrect normalized answer into a specific FailureCategory."""
    task_type = task.world_state.task_type

    if (
        isinstance(parsed_answer, int)
        and not isinstance(parsed_answer, bool)
        and isinstance(expected_answer, int)
        and not isinstance(expected_answer, bool)
    ):
        delta = abs(parsed_answer - expected_answer)
        if delta == 1:
            return (
                FailureCategory.OFF_BY_ONE_PERCEPTION,
                f"Off-by-one integer mismatch (parsed={parsed_answer}, expected={expected_answer}).",
            )
        if task_type == "curve_crossings":
            return (
                FailureCategory.SPATIAL_CROSSING_ERROR,
                f"Incorrect crossing count (parsed={parsed_answer}, expected={expected_answer}).",
            )
        if task_type == "threshold_breach":
            return (
                FailureCategory.MULTI_HOP_LOGIC_ERROR,
                f"Incorrect joint threshold breach count (parsed={parsed_answer}, expected={expected_answer}).",
            )

    if task_type == "counterfactual_peak" and isinstance(parsed_answer, str):
        chosen_spec = _find_series_by_name(task.world_state.series, parsed_answer)
        if chosen_spec is not None and _is_language_prior_trap(chosen_spec):
            return (
                FailureCategory.LANGUAGE_PRIOR_BIAS,
                f"Selected stereotyped trap series '{chosen_spec.name}' "
                f"(color={chosen_spec.color_hex}, label='{chosen_spec.semantic_label}') "
                f"instead of true peak '{expected_answer}'.",
            )
        return (
            FailureCategory.VALUE_EXTRACTION_ERROR,
            f"Selected non-peak series '{parsed_answer}' instead of '{expected_answer}'.",
        )

    return (
        FailureCategory.VALUE_EXTRACTION_ERROR,
        f"Incorrect extracted answer (parsed={parsed_answer!r}, expected={expected_answer!r}).",
    )


def grade_response(
    task: TaskRecord,
    raw_output: str | dict[str, object] | VLMOutputSchema | None,
) -> GradeResult:
    """Strictly parse, normalize, grade, and diagnose a VLM response against ground truth."""
    task_id = task.world_state.task_id
    expected = task.ground_truth.exact_answer

    parsed_schema, parse_error = _parse_vlm_output(raw_output)
    if parsed_schema is None:
        return GradeResult(
            task_id=task_id,
            is_correct=False,
            parsed_answer=None,
            expected_answer=expected,
            failure_category=FailureCategory.FORMAT_PARSE_ERROR,
            diagnostic_note=parse_error or "Unable to parse VLMOutputSchema.",
        )

    normalized, norm_error = _normalize_answer(parsed_schema.answer, task)
    if normalized is None:
        return GradeResult(
            task_id=task_id,
            is_correct=False,
            parsed_answer=None,
            expected_answer=expected,
            failure_category=FailureCategory.FORMAT_PARSE_ERROR,
            diagnostic_note=norm_error or "Parsed answer incompatible with task schema.",
        )

    if normalized == expected:
        return GradeResult(
            task_id=task_id,
            is_correct=True,
            parsed_answer=normalized,
            expected_answer=expected,
            failure_category=FailureCategory.CORRECT,
            diagnostic_note="Exact match with mathematical ground truth.",
        )

    category, note = _classify_failure(task, normalized, expected)
    return GradeResult(
        task_id=task_id,
        is_correct=False,
        parsed_answer=normalized,
        expected_answer=expected,
        failure_category=category,
        diagnostic_note=note,
    )

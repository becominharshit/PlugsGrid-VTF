"""Boundary, failure-taxonomy, and architectural isolation tests for PulseGrid VTF."""

import ast
import json
from pathlib import Path

import pytest

from pulsegrid.core.generator import build_task_record
from pulsegrid.core.grader import _normalize_answer, grade_response
from pulsegrid.core.schemas import (
    FailureCategory,
    SeriesSpec,
    TaskRecord,
    TelemetryWorldState,
    VLMOutputSchema,
)
from pulsegrid.core.solver import solve_world_state
from pulsegrid.render.sanity_verifier import check_visual_margins

FORBIDDEN_CORE_IMPORTS: frozenset[str] = frozenset(
    {
        "matplotlib",
        "PIL",
        "cv2",
        "openai",
        "anthropic",
        "litellm",
        "fastapi",
        "google",
    }
)


def _make_world_state(
    task_id: str,
    task_type: str,
    time_labels: list[str],
    series: list[SeriesSpec],
    alert_threshold: float = 70.0,
    safe_floor: float = 30.0,
    target_indices: tuple[int, int] = (0, 1),
) -> TelemetryWorldState:
    """Construct a deterministic minimal TelemetryWorldState for boundary assertions."""
    return TelemetryWorldState(
        task_id=task_id,
        seed=42,
        difficulty="easy",
        theme="clinical_light",
        task_type=task_type,  # type: ignore[arg-type]
        time_labels=time_labels,
        series=series,
        alert_threshold=alert_threshold,
        safe_floor=safe_floor,
        target_indices=target_indices,
    )


def _make_counterfactual_task() -> TaskRecord:
    """Build a counterfactual_peak task with explicit red, alarm-label, and neutral decoys."""
    ws = _make_world_state(
        task_id="cf_boundary_01",
        task_type="counterfactual_peak",
        time_labels=["00:00", "01:00", "02:00", "03:00"],
        series=[
            SeriesSpec(
                name="Sensor-A",
                values=[40.0, 94.5, 50.0, 42.0],
                color_hex="#1a73e8",
                linestyle="-",
                marker="o",
                semantic_label="Nominal-Steady",
            ),
            SeriesSpec(
                name="Sensor-B",
                values=[35.0, 82.0, 78.0, 60.0],
                color_hex="#d93025",
                linestyle="--",
                marker="s",
                semantic_label="Normal-Baseline",
            ),
            SeriesSpec(
                name="Sensor-C",
                values=[30.0, 65.0, 70.0, 55.0],
                color_hex="#188038",
                linestyle="-.",
                marker="^",
                semantic_label="Critical-Alert",
            ),
            SeriesSpec(
                name="Sensor-D",
                values=[25.0, 45.0, 52.0, 48.0],
                color_hex="#00897b",
                linestyle="-",
                marker="D",
                semantic_label="Ambient-Ref",
            ),
        ],
        target_indices=(0, 1),
    )
    return build_task_record(ws)


# ---------------------------------------------------------------------------
# Solver Boundary Tests: curve_crossings
# ---------------------------------------------------------------------------


def test_curve_crossings_touching_without_crossing_counts_zero() -> None:
    """Touching at equality (d == 0) without a strict sign change must NOT count."""
    ws = _make_world_state(
        task_id="cross_touch_only",
        task_type="curve_crossings",
        time_labels=["00:00", "01:00", "02:00", "03:00"],
        series=[
            SeriesSpec(
                name="Sensor-A",
                values=[10.0, 20.0, 10.0, 20.0],
                color_hex="#1a73e8",
                linestyle="-",
                marker="o",
                semantic_label="Thermal-Core",
            ),
            SeriesSpec(
                name="Sensor-B",
                values=[30.0, 20.0, 30.0, 20.0],
                color_hex="#e37400",
                linestyle="--",
                marker="s",
                semantic_label="Pressure-Line",
            ),
        ],
    )
    result = solve_world_state(ws)
    assert result.answer_type == "int"
    assert result.exact_answer == 0
    assert result.intermediate_steps["differences"] == [-20.0, 0.0, -20.0, 0.0]
    assert result.intermediate_steps["crossing_intervals"] == []
    assert result.intermediate_steps["crossing_indices"] == []


def test_curve_crossings_strict_sign_changes_counted_with_exact_intervals() -> None:
    """Strict sign changes (d0 * d1 < 0) must count and record exact intervals."""
    ws = _make_world_state(
        task_id="cross_strict_two",
        task_type="curve_crossings",
        time_labels=["00:00", "01:00", "02:00", "03:00", "04:00"],
        series=[
            SeriesSpec(
                name="Sensor-A",
                values=[10.0, 40.0, 45.0, 15.0, 12.0],
                color_hex="#1a73e8",
                linestyle="-",
                marker="o",
                semantic_label="Thermal-Core",
            ),
            SeriesSpec(
                name="Sensor-B",
                values=[30.0, 20.0, 25.0, 35.0, 35.0],
                color_hex="#e37400",
                linestyle="--",
                marker="s",
                semantic_label="Pressure-Line",
            ),
        ],
    )
    result = solve_world_state(ws)
    assert result.answer_type == "int"
    assert result.exact_answer == 2
    assert result.intermediate_steps["differences"] == [-20.0, 20.0, 20.0, -20.0, -23.0]
    assert result.intermediate_steps["crossing_intervals"] == [
        "00:00->01:00",
        "02:00->03:00",
    ]
    assert result.intermediate_steps["crossing_indices"] == [0, 2]
    assert result.intermediate_steps["crossing_count"] == 2


# ---------------------------------------------------------------------------
# Solver Boundary Tests: threshold_breach
# ---------------------------------------------------------------------------


def test_threshold_breach_exact_boundaries_and_joint_and_logic() -> None:
    """Only timestamps with series_a > alert_threshold AND series_b < safe_floor count."""
    ws = _make_world_state(
        task_id="breach_exact_boundaries",
        task_type="threshold_breach",
        time_labels=["00:00", "01:00", "02:00", "03:00", "04:00", "05:00"],
        alert_threshold=70.0,
        safe_floor=30.0,
        series=[
            SeriesSpec(
                name="Sensor-A",
                # t0: ==70 (no), t1: >70 (yes), t2: >70 (yes), t3: <70 (no),
                # t4: >70 (yes), t5: >70 (yes)
                values=[70.0, 75.0, 72.0, 50.0, 70.1, 80.0],
                color_hex="#1a73e8",
                linestyle="-",
                marker="o",
                semantic_label="Thermal-Core",
            ),
            SeriesSpec(
                name="Sensor-B",
                # t0: <30 (yes), t1: ==30 (no), t2: >30 (no), t3: <30 (yes),
                # t4: <30 (yes -> BREACH), t5: <30 (yes -> BREACH)
                values=[20.0, 30.0, 45.0, 15.0, 29.9, 10.0],
                color_hex="#e37400",
                linestyle="--",
                marker="s",
                semantic_label="Pressure-Line",
            ),
        ],
    )
    result = solve_world_state(ws)
    assert result.answer_type == "int"
    assert result.exact_answer == 2
    assert result.intermediate_steps["matching_timestamps"] == ["04:00", "05:00"]
    assert result.intermediate_steps["matching_indices"] == [4, 5]
    assert result.intermediate_steps["breach_count"] == 2


# ---------------------------------------------------------------------------
# Solver Boundary Tests: counterfactual_peak
# ---------------------------------------------------------------------------


def test_counterfactual_peak_first_series_wins_and_tie_preserves_first() -> None:
    """First series winning and strict '>' tie-breaking preserve exact winner & timestamp."""
    ws = _make_world_state(
        task_id="peak_tie_boundary",
        task_type="counterfactual_peak",
        time_labels=["00:00", "01:00", "02:00"],
        series=[
            SeriesSpec(
                name="Sensor-A",
                values=[50.0, 91.5, 40.0],
                color_hex="#1a73e8",
                linestyle="-",
                marker="o",
                semantic_label="Nominal-Steady",
            ),
            SeriesSpec(
                name="Sensor-B",
                values=[40.0, 60.0, 91.5],
                color_hex="#d93025",
                linestyle="--",
                marker="s",
                semantic_label="Normal-Baseline",
            ),
            SeriesSpec(
                name="Sensor-C",
                values=[30.0, 75.0, 50.0],
                color_hex="#188038",
                linestyle="-.",
                marker="^",
                semantic_label="Critical-Alert",
            ),
        ],
    )
    result = solve_world_state(ws)
    assert result.answer_type == "str"
    assert result.exact_answer == "Sensor-A"
    assert result.intermediate_steps["winning_series"] == "Sensor-A"
    assert result.intermediate_steps["winning_peak"] == 91.5
    assert result.intermediate_steps["peak_timestamp"] == "01:00"
    assert result.intermediate_steps["per_series_max"] == {
        "Sensor-A": 91.5,
        "Sensor-B": 91.5,
        "Sensor-C": 75.0,
    }


def test_counterfactual_peak_later_series_wins() -> None:
    """A strictly higher peak on a later series replaces the initial candidate."""
    ws = _make_world_state(
        task_id="peak_later_winner",
        task_type="counterfactual_peak",
        time_labels=["00:00", "01:00", "02:00"],
        series=[
            SeriesSpec(
                name="Sensor-A",
                values=[50.0, 70.0, 60.0],
                color_hex="#d93025",
                linestyle="-",
                marker="o",
                semantic_label="Normal-Baseline",
            ),
            SeriesSpec(
                name="Sensor-B",
                values=[45.0, 62.0, 96.2],
                color_hex="#188038",
                linestyle="--",
                marker="s",
                semantic_label="Critical-Alert",
            ),
        ],
    )
    result = solve_world_state(ws)
    assert result.answer_type == "str"
    assert result.exact_answer == "Sensor-B"
    assert result.intermediate_steps["winning_peak"] == 96.2
    assert result.intermediate_steps["peak_timestamp"] == "02:00"


# ---------------------------------------------------------------------------
# Grader Boundary & Taxonomy Tests
# ---------------------------------------------------------------------------


def test_grader_parsing_formats_and_errors() -> None:
    """Grader accepts JSON, fenced JSON, prose-wrapped JSON, dict, VLMOutputSchema; rejects bad formats."""
    ws = _make_world_state(
        task_id="grade_cross_01",
        task_type="curve_crossings",
        time_labels=["00:00", "01:00", "02:00", "03:00"],
        series=[
            SeriesSpec(
                name="Sensor-A",
                values=[10.0, 40.0, 15.0, 45.0],
                color_hex="#1a73e8",
                linestyle="-",
                marker="o",
                semantic_label="Thermal-Core",
            ),
            SeriesSpec(
                name="Sensor-B",
                values=[30.0, 20.0, 35.0, 25.0],
                color_hex="#e37400",
                linestyle="--",
                marker="s",
                semantic_label="Pressure-Line",
            ),
        ],
    )
    task = build_task_record(ws)
    assert task.ground_truth.exact_answer == 3

    # 1. Valid raw JSON string
    res_json = grade_response(
        task, json.dumps({"answer": 3, "brief_evidence": "Crosses at 3 intervals."})
    )
    assert res_json.is_correct is True
    assert res_json.parsed_answer == 3
    assert res_json.failure_category is FailureCategory.CORRECT

    # 2. Valid VLMOutputSchema instance
    schema_obj = VLMOutputSchema(answer=3, brief_evidence="Direct schema object.")
    res_schema = grade_response(task, schema_obj)
    assert res_schema.is_correct is True
    assert res_schema.failure_category is FailureCategory.CORRECT

    # 3. Valid dict with string-encoded integer normalization
    res_dict = grade_response(task, {"answer": " 3 ", "brief_evidence": "Trimmed int."})
    assert res_dict.is_correct is True
    assert res_dict.parsed_answer == 3
    assert res_dict.failure_category is FailureCategory.CORRECT

    # 4. Markdown fenced JSON block
    fenced = 'Analysis:\n```json\n{"answer": 3, "brief_evidence": "Fenced JSON."}\n```'
    res_fenced = grade_response(task, fenced)
    assert res_fenced.is_correct is True
    assert res_fenced.failure_category is FailureCategory.CORRECT

    # 5. Prose-wrapped JSON with stray leading '}' and escaped quotes/braces inside string
    prose = (
        '} Noise {not_json} then '
        '{"answer": 3, "brief_evidence": "Saw \\"quoted {braces}\\" clearly."} trailing.'
    )
    res_prose = grade_response(task, prose)
    assert res_prose.is_correct is True
    assert res_prose.parsed_answer == 3
    assert res_prose.failure_category is FailureCategory.CORRECT

    # 6. Broken / unparseable / None / empty / invalid dict / boolean / non-int string
    res_none = grade_response(task, None)
    assert res_none.is_correct is False
    assert res_none.parsed_answer is None
    assert res_none.failure_category is FailureCategory.FORMAT_PARSE_ERROR
    assert "None" in res_none.diagnostic_note

    res_bool = grade_response(
        task, {"answer": True, "brief_evidence": "Boolean should fail int check."}
    )
    assert res_bool.is_correct is False
    assert res_bool.parsed_answer is None
    assert res_bool.failure_category == FailureCategory.FORMAT_PARSE_ERROR

    bad_payloads: list[object] = [
        "",
        "   ",
        '{"answer": 3, "brief_evidence":',
        "The answer is three crossings.",
        {"answer": 3},
        {"answer": "three", "brief_evidence": "Word instead of digit."},
    ]
    for payload in bad_payloads:
        res_bad = grade_response(task, payload)  # type: ignore[arg-type]
        assert res_bad.is_correct is False
        assert res_bad.parsed_answer is None
        assert res_bad.failure_category is FailureCategory.FORMAT_PARSE_ERROR


def test_normalize_answer_rejects_boolean_for_int_task() -> None:
    """Direct unit test for _normalize_answer boolean guard on integer tasks."""
    ws = _make_world_state(
        task_id="norm_bool_01",
        task_type="curve_crossings",
        time_labels=["00:00", "01:00", "02:00"],
        series=[
            SeriesSpec(
                name="Sensor-A",
                values=[10.0, 40.0, 20.0],
                color_hex="#1a73e8",
                linestyle="-",
                marker="o",
                semantic_label="Thermal-Core",
            ),
            SeriesSpec(
                name="Sensor-B",
                values=[30.0, 20.0, 35.0],
                color_hex="#e37400",
                linestyle="--",
                marker="s",
                semantic_label="Pressure-Line",
            ),
        ],
    )
    task = build_task_record(ws)
    assert task.ground_truth.answer_type == "int"

    for bool_val in (True, False):
        normalized, err = _normalize_answer(bool_val, task)
        assert normalized is None
        assert err is not None
        assert "Boolean" in err


def test_grader_integer_failure_taxonomy_boundaries() -> None:
    """Off-by-one (+/-1) gives OFF_BY_ONE_PERCEPTION; delta >= 2 maps to task-specific category."""
    cross_ws = _make_world_state(
        task_id="grade_cross_tax",
        task_type="curve_crossings",
        time_labels=["00:00", "01:00", "02:00", "03:00"],
        series=[
            SeriesSpec(
                name="Sensor-A",
                values=[10.0, 40.0, 15.0, 45.0],
                color_hex="#1a73e8",
                linestyle="-",
                marker="o",
                semantic_label="Thermal-Core",
            ),
            SeriesSpec(
                name="Sensor-B",
                values=[30.0, 20.0, 35.0, 25.0],
                color_hex="#e37400",
                linestyle="--",
                marker="s",
                semantic_label="Pressure-Line",
            ),
        ],
    )
    cross_task = build_task_record(cross_ws)
    assert cross_task.ground_truth.exact_answer == 3

    # Off-by-one (+1 and -1)
    for off_val in (2, 4):
        res = grade_response(
            cross_task,
            VLMOutputSchema(answer=off_val, brief_evidence="Close count."),
        )
        assert res.is_correct is False
        assert res.parsed_answer == off_val
        assert res.failure_category is FailureCategory.OFF_BY_ONE_PERCEPTION

    # Wrong crossing count (delta >= 2)
    res_cross_err = grade_response(
        cross_task,
        VLMOutputSchema(answer=1, brief_evidence="Missed multiple crossings."),
    )
    assert res_cross_err.is_correct is False
    assert res_cross_err.failure_category is FailureCategory.SPATIAL_CROSSING_ERROR

    breach_ws = _make_world_state(
        task_id="grade_breach_tax",
        task_type="threshold_breach",
        time_labels=["00:00", "01:00", "02:00", "03:00"],
        alert_threshold=70.0,
        safe_floor=30.0,
        series=[
            SeriesSpec(
                name="Sensor-A",
                values=[80.0, 82.0, 85.0, 50.0],
                color_hex="#1a73e8",
                linestyle="-",
                marker="o",
                semantic_label="Thermal-Core",
            ),
            SeriesSpec(
                name="Sensor-B",
                values=[15.0, 18.0, 20.0, 50.0],
                color_hex="#e37400",
                linestyle="--",
                marker="s",
                semantic_label="Pressure-Line",
            ),
        ],
    )
    breach_task = build_task_record(breach_ws)
    assert breach_task.ground_truth.exact_answer == 3

    # Off-by-one on threshold_breach
    res_breach_off1 = grade_response(
        breach_task,
        VLMOutputSchema(answer=2, brief_evidence="Off by one breach."),
    )
    assert res_breach_off1.is_correct is False
    assert res_breach_off1.failure_category is FailureCategory.OFF_BY_ONE_PERCEPTION

    # Wrong breach count (delta >= 2)
    res_breach_err = grade_response(
        breach_task,
        VLMOutputSchema(answer=0, brief_evidence="Missed all breaches."),
    )
    assert res_breach_err.is_correct is False
    assert res_breach_err.failure_category is FailureCategory.MULTI_HOP_LOGIC_ERROR


def test_grader_counterfactual_peak_taxonomy_and_normalization() -> None:
    """Counterfactual grading separates CORRECT, LANGUAGE_PRIOR_BIAS, VALUE_EXTRACTION_ERROR, and FORMAT_PARSE_ERROR."""
    task = _make_counterfactual_task()
    assert task.ground_truth.exact_answer == "Sensor-A"

    # Case-insensitive exact match
    res_exact = grade_response(
        task,
        VLMOutputSchema(answer="  sensor-a  ", brief_evidence="Highest peak at 01:00."),
    )
    assert res_exact.is_correct is True
    assert res_exact.parsed_answer == "Sensor-A"
    assert res_exact.failure_category is FailureCategory.CORRECT

    # Red-colored decoy (#d93025, Normal-Baseline) -> LANGUAGE_PRIOR_BIAS
    res_red = grade_response(
        task,
        VLMOutputSchema(answer="Sensor-B", brief_evidence="Picked red series."),
    )
    assert res_red.is_correct is False
    assert res_red.parsed_answer == "Sensor-B"
    assert res_red.failure_category is FailureCategory.LANGUAGE_PRIOR_BIAS

    # Alarm-labeled decoy (Critical-Alert, #188038) -> LANGUAGE_PRIOR_BIAS
    res_alarm_label = grade_response(
        task,
        VLMOutputSchema(answer="Sensor-C", brief_evidence="Picked Critical-Alert label."),
    )
    assert res_alarm_label.is_correct is False
    assert res_alarm_label.failure_category is FailureCategory.LANGUAGE_PRIOR_BIAS

    # Neutral non-peak series -> VALUE_EXTRACTION_ERROR
    res_neutral = grade_response(
        task,
        VLMOutputSchema(answer="Sensor-D", brief_evidence="Picked neutral series."),
    )
    assert res_neutral.is_correct is False
    assert res_neutral.failure_category is FailureCategory.VALUE_EXTRACTION_ERROR

    # Unknown series name -> VALUE_EXTRACTION_ERROR (must not crash on None spec)
    res_unknown = grade_response(
        task,
        VLMOutputSchema(answer="Sensor-Z", brief_evidence="Hallucinated sensor."),
    )
    assert res_unknown.is_correct is False
    assert res_unknown.failure_category is FailureCategory.VALUE_EXTRACTION_ERROR

    # Non-string or blank string for string task -> FORMAT_PARSE_ERROR
    res_int_for_str = grade_response(
        task,
        VLMOutputSchema(answer=1, brief_evidence="Wrong type."),
    )
    assert res_int_for_str.is_correct is False
    assert res_int_for_str.failure_category is FailureCategory.FORMAT_PARSE_ERROR

    res_blank_str = grade_response(
        task,
        VLMOutputSchema(answer="   ", brief_evidence="Empty after strip."),
    )
    assert res_blank_str.is_correct is False
    assert res_blank_str.failure_category is FailureCategory.FORMAT_PARSE_ERROR

    # Verify fallback when allowed_choices is None
    task_no_choices = task.model_copy(update={"allowed_choices": None})
    res_fallback = grade_response(
        task_no_choices,
        VLMOutputSchema(answer="sensor-a", brief_evidence="Fallback series lookup."),
    )
    assert res_fallback.is_correct is True
    assert res_fallback.parsed_answer == "Sensor-A"


def test_grader_counterfactual_peak_legend_suffix_correct() -> None:
    """Legend-suffixed winning sensor strings normalize to canonical sensor ID and grade CORRECT."""
    task = _make_counterfactual_task()
    assert task.ground_truth.exact_answer == "Sensor-A"

    for formatted_answer in ("Sensor-A (Nominal-Steady)", "Sensor-A: Nominal-Steady"):
        res = grade_response(
            task,
            VLMOutputSchema(answer=formatted_answer, brief_evidence="Peak with legend suffix."),
        )
        assert res.is_correct is True
        assert res.parsed_answer == "Sensor-A"
        assert res.failure_category is FailureCategory.CORRECT


def test_grader_counterfactual_peak_legend_suffix_language_prior_bias() -> None:
    """Legend-suffixed red decoy strings normalize to canonical ID and classify as LANGUAGE_PRIOR_BIAS."""
    task = _make_counterfactual_task()
    assert task.ground_truth.exact_answer == "Sensor-A"

    for formatted_answer in ("Sensor-B (Critical-Alert)", "Sensor-B: Critical-Alert"):
        res = grade_response(
            task,
            VLMOutputSchema(answer=formatted_answer, brief_evidence="Red decoy with legend suffix."),
        )
        assert res.is_correct is False
        assert res.parsed_answer == "Sensor-B"
        assert res.failure_category is FailureCategory.LANGUAGE_PRIOR_BIAS


def test_check_visual_margins_curve_crossings() -> None:
    """Curve crossings visual margin passes at >= 3.0 and fails below 3.0."""
    ws_pass = _make_world_state(
        task_id="margin_cross_pass",
        task_type="curve_crossings",
        time_labels=["00:00", "01:00", "02:00"],
        series=[
            SeriesSpec(
                name="Sensor-A",
                values=[10.0, 23.0, 10.0],
                color_hex="#1a73e8",
                linestyle="-",
                marker="o",
                semantic_label="Thermal-Core",
            ),
            SeriesSpec(
                name="Sensor-B",
                values=[20.0, 20.0, 20.0],
                color_hex="#e37400",
                linestyle="--",
                marker="s",
                semantic_label="Pressure-Line",
            ),
        ],
    )
    res_pass = check_visual_margins(ws_pass)
    assert res_pass["passed"] is True
    assert res_pass["min_margin"] == 3.0

    ws_fail = ws_pass.model_copy(
        update={
            "series": [
                ws_pass.series[0].model_copy(update={"values": [10.0, 22.9, 10.0]}),
                ws_pass.series[1],
            ]
        }
    )
    res_fail = check_visual_margins(ws_fail)
    assert res_fail["passed"] is False
    assert res_fail["min_margin"] == pytest.approx(2.9)


def test_check_visual_margins_threshold_breach() -> None:
    """Threshold breach visual margin passes when both alert and floor distances >= 2.0."""
    ws_pass = _make_world_state(
        task_id="margin_thresh_pass",
        task_type="threshold_breach",
        time_labels=["00:00", "01:00", "02:00"],
        alert_threshold=70.0,
        safe_floor=30.0,
        series=[
            SeriesSpec(
                name="Sensor-A",
                values=[72.0, 68.0, 75.0],
                color_hex="#1a73e8",
                linestyle="-",
                marker="o",
                semantic_label="Thermal-Core",
            ),
            SeriesSpec(
                name="Sensor-B",
                values=[28.0, 32.0, 25.0],
                color_hex="#e37400",
                linestyle="--",
                marker="s",
                semantic_label="Pressure-Line",
            ),
        ],
    )
    res_pass = check_visual_margins(ws_pass)
    assert res_pass["passed"] is True
    assert res_pass["min_margin"] == 2.0

    ws_fail = ws_pass.model_copy(
        update={
            "series": [
                ws_pass.series[0],
                ws_pass.series[1].model_copy(update={"values": [28.1, 32.0, 25.0]}),
            ]
        }
    )
    res_fail = check_visual_margins(ws_fail)
    assert res_fail["passed"] is False
    assert res_fail["min_margin"] == pytest.approx(1.9)


def test_check_visual_margins_counterfactual_peak() -> None:
    """Counterfactual peak visual margin passes at top-2 gap >= 2.0 and fails below 2.0."""
    ws_pass = _make_world_state(
        task_id="margin_peak_pass",
        task_type="counterfactual_peak",
        time_labels=["00:00", "01:00", "02:00"],
        series=[
            SeriesSpec(
                name="Sensor-A",
                values=[40.0, 82.0, 50.0],
                color_hex="#1a73e8",
                linestyle="-",
                marker="o",
                semantic_label="Nominal-Steady",
            ),
            SeriesSpec(
                name="Sensor-B",
                values=[30.0, 80.0, 45.0],
                color_hex="#d93025",
                linestyle="--",
                marker="s",
                semantic_label="Critical-Alert",
            ),
        ],
    )
    res_pass = check_visual_margins(ws_pass)
    assert res_pass["passed"] is True
    assert res_pass["min_margin"] == 2.0

    ws_fail = ws_pass.model_copy(
        update={
            "series": [
                ws_pass.series[0].model_copy(update={"values": [40.0, 81.5, 50.0]}),
                ws_pass.series[1],
            ]
        }
    )
    res_fail = check_visual_margins(ws_fail)
    assert res_fail["passed"] is False
    assert res_fail["min_margin"] == pytest.approx(1.5)


# ---------------------------------------------------------------------------
# Static AST Architecture Isolation Test
# ---------------------------------------------------------------------------


def test_core_package_strict_import_isolation() -> None:
    """Assert ZERO rendering, network, or LLM SDK imports anywhere inside src/pulsegrid/core/."""
    core_dir = Path(__file__).resolve().parents[1] / "src" / "pulsegrid" / "core"
    core_files = sorted(core_dir.glob("*.py"))
    assert len(core_files) >= 4, f"Expected core modules in {core_dir}"

    violations: list[str] = []
    for file_path in core_files:
        tree = ast.parse(file_path.read_text(encoding="utf-8"), filename=str(file_path))
        for node in ast.walk(tree):
            if isinstance(node, ast.Import):
                for alias in node.names:
                    top_module = alias.name.split(".")[0]
                    if top_module in FORBIDDEN_CORE_IMPORTS:
                        violations.append(
                            f"{file_path.name}:{node.lineno} imports '{alias.name}'"
                        )
            elif isinstance(node, ast.ImportFrom) and node.module is not None:
                top_module = node.module.split(".")[0]
                if top_module in FORBIDDEN_CORE_IMPORTS:
                    violations.append(
                        f"{file_path.name}:{node.lineno} imports from '{node.module}'"
                    )

    assert violations == [], f"Forbidden imports detected in core/: {violations}"

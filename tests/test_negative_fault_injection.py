"""Task-level and pipeline-level negative fault injection tests for PulseGrid VTF."""

import hashlib
import io
import json
from pathlib import Path

from PIL import Image, ImageDraw

from pulsegrid.core.generator import build_task_record, generate_world_state
from pulsegrid.core.grader import grade_response
from pulsegrid.core.schemas import FailureCategory, VLMOutputSchema
from pulsegrid.render.bundle import export_verified_bundle
from pulsegrid.render.sanity_verifier import verify_png_sanity


def _make_blank_white_png(size: tuple[int, int] = (768, 512)) -> bytes:
    """Create a solid white PNG payload simulating a blank/failed chart render."""
    buffer = io.BytesIO()
    image = Image.new("RGB", size, color=(255, 255, 255))
    image.save(buffer, format="PNG")
    return buffer.getvalue()


def _make_wrong_size_high_contrast_png(size: tuple[int, int] = (320, 240)) -> bytes:
    """Create a high-contrast PNG with incorrect dimensions."""
    buffer = io.BytesIO()
    image = Image.new("RGB", size, color=(255, 255, 255))
    draw = ImageDraw.Draw(image)
    draw.rectangle((40, 40, size[0] - 40, size[1] - 40), fill=(20, 40, 120))
    draw.line((40, 40, size[0] - 40, size[1] - 40), fill=(220, 30, 30), width=4)
    image.save(buffer, format="PNG")
    return buffer.getvalue()


def test_fault_injection_corrupted_blank_and_wrong_size_png_rejected() -> None:
    """Blank white PNG, wrong-size PNG, and corrupted bytes must fail verify_png_sanity."""
    blank_result = verify_png_sanity(_make_blank_white_png((768, 512)))
    assert blank_result.passed is False
    assert blank_result.checks["exact_dimensions"] is True
    assert blank_result.checks["sufficient_contrast"] is False
    assert blank_result.checks["non_uniform_center"] is False
    assert len(blank_result.failure_reasons) >= 1

    wrong_size_result = verify_png_sanity(_make_wrong_size_high_contrast_png((320, 240)))
    assert wrong_size_result.passed is False
    assert wrong_size_result.width == 320
    assert wrong_size_result.height == 240
    assert wrong_size_result.checks["exact_dimensions"] is False
    assert any("768x512" in reason for reason in wrong_size_result.failure_reasons)

    corrupted_result = verify_png_sanity(b"\x89PNG\r\n\x1a\ncorrupted_payload")
    assert corrupted_result.passed is False
    assert corrupted_result.checks["valid_png"] is False
    assert len(corrupted_result.failure_reasons) >= 1


def test_fault_injection_swapped_image_hash_detected(tmp_path: Path) -> None:
    """Comparing task_a's PNG SHA-256 against task_b's manifest entry detects image swaps."""
    task_a = build_task_record(
        generate_world_state(
            seed=101,
            difficulty="easy",
            theme="clinical_light",
            task_type="curve_crossings",
        )
    )
    task_b = build_task_record(
        generate_world_state(
            seed=202,
            difficulty="medium",
            theme="icu_dark",
            task_type="threshold_breach",
        )
    )

    manifest = export_verified_bundle([task_a, task_b], tmp_path)
    assert manifest["total_requested"] == 2
    assert manifest["total_passed"] == 2
    assert manifest["total_rejected"] == 0

    manifest_disk = json.loads((tmp_path / "manifest.json").read_text(encoding="utf-8"))
    entries_by_id = {entry["task_id"]: entry for entry in manifest_disk["tasks"]}
    entry_a = entries_by_id[task_a.world_state.task_id]
    entry_b = entries_by_id[task_b.world_state.task_id]

    png_a_path = tmp_path / entry_a["image_relpath"]
    png_b_path = tmp_path / entry_b["image_relpath"]

    actual_sha_a = hashlib.sha256(png_a_path.read_bytes()).hexdigest()
    actual_sha_b = hashlib.sha256(png_b_path.read_bytes()).hexdigest()

    # Baseline integrity passes
    assert actual_sha_a == entry_a["image_sha256"]
    assert actual_sha_b == entry_b["image_sha256"]

    # Swapped image hash fault is 100% detected
    assert actual_sha_a != entry_b["image_sha256"]
    assert actual_sha_b != entry_a["image_sha256"]

    # Inject on-disk file swap and verify integrity audit detects mismatch
    png_b_path.write_bytes(png_a_path.read_bytes())
    swapped_sha_b = hashlib.sha256(png_b_path.read_bytes()).hexdigest()
    assert swapped_sha_b != entry_b["image_sha256"]


def test_fault_injection_shifted_reference_answer_caught_by_grader() -> None:
    """Shifting integer ground truth by +1 or selecting wrong peak series fails grading."""
    breach_task = build_task_record(
        generate_world_state(
            seed=303,
            difficulty="medium",
            theme="clinical_light",
            task_type="threshold_breach",
        )
    )
    true_int_answer = breach_task.ground_truth.exact_answer
    assert isinstance(true_int_answer, int)

    shifted_int_result = grade_response(
        breach_task,
        VLMOutputSchema(
            answer=true_int_answer + 1,
            brief_evidence="Injected +1 shifted answer.",
        ),
    )
    assert shifted_int_result.is_correct is False
    assert shifted_int_result.failure_category is FailureCategory.OFF_BY_ONE_PERCEPTION

    peak_task = build_task_record(
        generate_world_state(
            seed=404,
            difficulty="medium",
            theme="icu_dark",
            task_type="counterfactual_peak",
        )
    )
    true_peak_name = peak_task.ground_truth.exact_answer
    assert isinstance(true_peak_name, str)

    wrong_series_name = next(
        spec.name for spec in peak_task.world_state.series if spec.name != true_peak_name
    )
    shifted_peak_result = grade_response(
        peak_task,
        VLMOutputSchema(
            answer=wrong_series_name,
            brief_evidence="Injected wrong peak series.",
        ),
    )
    assert shifted_peak_result.is_correct is False
    assert shifted_peak_result.failure_category in {
        FailureCategory.LANGUAGE_PRIOR_BIAS,
        FailureCategory.VALUE_EXTRACTION_ERROR,
    }


def test_fault_injection_truncated_and_malformed_vlm_json_classified_as_parse_error() -> None:
    """Truncated or malformed VLM outputs must map strictly to FORMAT_PARSE_ERROR."""
    task = build_task_record(
        generate_world_state(
            seed=505,
            difficulty="easy",
            theme="clinical_light",
            task_type="curve_crossings",
        )
    )

    malformed_outputs: list[str] = [
        '{"answer": 2, "brief_evi',
        '{"answer": 2}',
        '{"wrong_key": 2, "brief_evidence": "missing answer"}',
        "```json\n{\"answer\": 2, \"brief_evidence\": \"unterminated\n```",
        "I counted 2 crossings between Sensor-A and Sensor-B.",
    ]

    for malformed in malformed_outputs:
        result = grade_response(task, malformed)
        assert result.is_correct is False
        assert result.parsed_answer is None
        assert result.failure_category is FailureCategory.FORMAT_PARSE_ERROR

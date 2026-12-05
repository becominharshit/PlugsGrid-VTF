"""Bit-exact rendering determinism and visual sanity tests for PulseGrid VTF."""

import pytest

from pulsegrid.core.generator import generate_world_state, make_costume_twin
from pulsegrid.core.schemas import DifficultyTier, TaskType, ThemeMode
from pulsegrid.render.chart_renderer import render_world_state
from pulsegrid.render.sanity_verifier import EXPECTED_IMAGE_SIZE, verify_png_sanity


@pytest.mark.parametrize("theme", ["clinical_light", "icu_dark"])
@pytest.mark.parametrize(
    "task_type",
    ["curve_crossings", "threshold_breach", "counterfactual_peak"],
)
@pytest.mark.parametrize("difficulty", ["easy", "medium", "hard"])
def test_render_world_state_bit_exact_determinism_and_sanity(
    theme: ThemeMode,
    task_type: TaskType,
    difficulty: DifficultyTier,
) -> None:
    """Repeated renders produce identical PNG bytes and SHA-256 and pass visual sanity."""
    ws = generate_world_state(
        seed=2026,
        difficulty=difficulty,
        theme=theme,
        task_type=task_type,
    )

    first_out = render_world_state(ws)
    second_out = render_world_state(ws)

    assert first_out.task_id == ws.task_id
    assert first_out.image_sha256 == second_out.image_sha256
    assert first_out.png_bytes == second_out.png_bytes

    assert first_out.sanity.passed is True, (
        f"Sanity check failed for ({theme}, {task_type}, {difficulty}): "
        f"{first_out.sanity.failure_reasons}"
    )
    assert (first_out.sanity.width, first_out.sanity.height) == EXPECTED_IMAGE_SIZE
    assert first_out.sanity.contrast_std >= 12.0

    reverified = verify_png_sanity(first_out.png_bytes)
    assert reverified.passed is True
    assert (reverified.width, reverified.height) == EXPECTED_IMAGE_SIZE


@pytest.mark.parametrize(
    "task_type",
    ["curve_crossings", "threshold_breach", "counterfactual_peak"],
)
def test_costume_twin_produces_distinct_valid_image(task_type: TaskType) -> None:
    """Flipping theme via make_costume_twin produces a distinct verified PNG digest."""
    base_ws = generate_world_state(
        seed=777,
        difficulty="medium",
        theme="clinical_light",
        task_type=task_type,
    )
    twin_ws = make_costume_twin(base_ws)

    base_render = render_world_state(base_ws)
    twin_render = render_world_state(twin_ws)

    assert base_render.sanity.passed is True
    assert twin_render.sanity.passed is True
    assert base_render.image_sha256 != twin_render.image_sha256

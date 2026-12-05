"""Hypothesis property-based tests for determinism, metamorphic twins, and zero-leak prompts."""

import re

from hypothesis import given, settings
from hypothesis import strategies as st

from pulsegrid.core.generator import (
    build_question,
    compute_world_state_sha256,
    generate_world_state,
    make_costume_twin,
    make_counterfactual_twin,
)
from pulsegrid.core.schemas import DifficultyTier, TaskType, ThemeMode
from pulsegrid.core.solver import solve_world_state

SEED_STRATEGY = st.integers(min_value=0, max_value=100_000)
DIFFICULTY_STRATEGY = st.sampled_from(("easy", "medium", "hard"))
THEME_STRATEGY = st.sampled_from(("clinical_light", "icu_dark"))
TASK_TYPE_STRATEGY = st.sampled_from(
    ("curve_crossings", "threshold_breach", "counterfactual_peak")
)

HEX_COLOR_PATTERN = re.compile(r"#[0-9a-fA-F]{6}")


@settings(max_examples=40, deadline=None)
@given(
    seed=SEED_STRATEGY,
    difficulty=DIFFICULTY_STRATEGY,
    theme=THEME_STRATEGY,
    task_type=TASK_TYPE_STRATEGY,
)
def test_determinism_invariant(
    seed: int,
    difficulty: DifficultyTier,
    theme: ThemeMode,
    task_type: TaskType,
) -> None:
    """Identical (seed, difficulty, theme, task_type) yields identical world state and solution."""
    ws_first = generate_world_state(
        seed=seed,
        difficulty=difficulty,
        theme=theme,
        task_type=task_type,
    )
    ws_second = generate_world_state(
        seed=seed,
        difficulty=difficulty,
        theme=theme,
        task_type=task_type,
    )

    assert ws_first == ws_second
    assert compute_world_state_sha256(ws_first) == compute_world_state_sha256(ws_second)

    sol_first = solve_world_state(ws_first)
    sol_second = solve_world_state(ws_second)
    assert sol_first == sol_second


@settings(max_examples=40, deadline=None)
@given(
    seed=SEED_STRATEGY,
    difficulty=DIFFICULTY_STRATEGY,
    theme=THEME_STRATEGY,
    task_type=TASK_TYPE_STRATEGY,
)
def test_metamorphic_costume_twin_preserves_ground_truth(
    seed: int,
    difficulty: DifficultyTier,
    theme: ThemeMode,
    task_type: TaskType,
) -> None:
    """Costume twin flips theme and styling while preserving exact mathematical ground truth."""
    base_ws = generate_world_state(
        seed=seed,
        difficulty=difficulty,
        theme=theme,
        task_type=task_type,
        twin_group_id=f"grp_{seed}",
        twin_role="base",
    )
    twin_ws = make_costume_twin(base_ws)

    assert twin_ws.theme != base_ws.theme
    assert twin_ws.twin_role == "costume_twin"
    assert twin_ws.twin_group_id == base_ws.twin_group_id

    for base_spec, twin_spec in zip(base_ws.series, twin_ws.series):
        assert twin_spec.values == base_spec.values
        assert twin_spec.linestyle != base_spec.linestyle
        assert twin_spec.marker != base_spec.marker

    base_solution = solve_world_state(base_ws)
    twin_solution = solve_world_state(twin_ws)
    assert twin_solution.exact_answer == base_solution.exact_answer
    assert twin_solution.answer_type == base_solution.answer_type


@settings(max_examples=40, deadline=None)
@given(
    seed=SEED_STRATEGY,
    difficulty=DIFFICULTY_STRATEGY,
    theme=THEME_STRATEGY,
)
def test_counterfactual_twin_shifts_threshold_breach_by_exactly_one(
    seed: int,
    difficulty: DifficultyTier,
    theme: ThemeMode,
) -> None:
    """Counterfactual twin mutates threshold_breach so exact_answer shifts by exactly +/-1."""
    base_ws = generate_world_state(
        seed=seed,
        difficulty=difficulty,
        theme=theme,
        task_type="threshold_breach",
        twin_group_id=f"cf_grp_{seed}",
        twin_role="base",
    )
    cf_ws = make_counterfactual_twin(base_ws)

    assert cf_ws.twin_role == "counterfactual_twin"
    assert cf_ws.twin_group_id == base_ws.twin_group_id

    base_answer = solve_world_state(base_ws).exact_answer
    cf_answer = solve_world_state(cf_ws).exact_answer
    assert isinstance(base_answer, int)
    assert isinstance(cf_answer, int)
    assert abs(cf_answer - base_answer) == 1


@settings(max_examples=40, deadline=None)
@given(
    seed=SEED_STRATEGY,
    difficulty=DIFFICULTY_STRATEGY,
    theme=THEME_STRATEGY,
    task_type=TASK_TYPE_STRATEGY,
)
def test_zero_leak_question_invariant(
    seed: int,
    difficulty: DifficultyTier,
    theme: ThemeMode,
    task_type: TaskType,
) -> None:
    """Question text never leaks hex colors or raw counterfactual_peak ground-truth answer."""
    ws = generate_world_state(
        seed=seed,
        difficulty=difficulty,
        theme=theme,
        task_type=task_type,
    )
    question = build_question(ws)
    solution = solve_world_state(ws)

    assert HEX_COLOR_PATTERN.search(question) is None

    if task_type == "counterfactual_peak":
        answer_str = str(solution.exact_answer)
        assert answer_str not in question
        assert answer_str.lower() not in question.lower()

"""Pure-Python core package for PulseGrid VTF schemas, generation, solving, and grading."""

from pulsegrid.core.generator import (
    build_question,
    build_task_record,
    compute_world_state_sha256,
    generate_stratified_suite,
    generate_world_state,
    make_costume_twin,
    make_counterfactual_twin,
)
from pulsegrid.core.grader import grade_response
from pulsegrid.core.schemas import (
    AnswerType,
    DifficultyTier,
    FailureCategory,
    GradeResult,
    LineStyle,
    MarkerStyle,
    SeriesSpec,
    SolverResult,
    TaskRecord,
    TaskType,
    TelemetryWorldState,
    ThemeMode,
    TwinRole,
    VLMOutputSchema,
)
from pulsegrid.core.solver import solve_world_state

__all__ = [
    "AnswerType",
    "DifficultyTier",
    "FailureCategory",
    "GradeResult",
    "LineStyle",
    "MarkerStyle",
    "SeriesSpec",
    "SolverResult",
    "TaskRecord",
    "TaskType",
    "TelemetryWorldState",
    "ThemeMode",
    "TwinRole",
    "VLMOutputSchema",
    "build_question",
    "build_task_record",
    "compute_world_state_sha256",
    "generate_stratified_suite",
    "generate_world_state",
    "grade_response",
    "make_costume_twin",
    "make_counterfactual_twin",
    "solve_world_state",
]

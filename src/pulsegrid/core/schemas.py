"""Strict Pydantic v2 schemas for PulseGrid VTF core telemetry tasks."""

from enum import Enum
import math
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, model_validator

DifficultyTier = Literal["easy", "medium", "hard"]
ThemeMode = Literal["clinical_light", "icu_dark"]
TaskType = Literal["curve_crossings", "threshold_breach", "counterfactual_peak"]
LineStyle = Literal["-", "--", "-."]
MarkerStyle = Literal["o", "s", "^", "D"]
TwinRole = Literal["base", "costume_twin", "counterfactual_twin"]
AnswerType = Literal["int", "str"]


class FailureCategory(str, Enum):
    """Diagnostic failure taxonomy for VLM telemetry evaluation."""

    CORRECT = "CORRECT"
    FORMAT_PARSE_ERROR = "FORMAT_PARSE_ERROR"
    SPATIAL_CROSSING_ERROR = "SPATIAL_CROSSING_ERROR"
    MULTI_HOP_LOGIC_ERROR = "MULTI_HOP_LOGIC_ERROR"
    LANGUAGE_PRIOR_BIAS = "LANGUAGE_PRIOR_BIAS"
    VALUE_EXTRACTION_ERROR = "VALUE_EXTRACTION_ERROR"
    OFF_BY_ONE_PERCEPTION = "OFF_BY_ONE_PERCEPTION"


class SeriesSpec(BaseModel):
    """Immutable specification of a single telemetry sensor series."""

    model_config = ConfigDict(strict=True, frozen=True)

    name: str = Field(min_length=1)
    values: list[float] = Field(min_length=2)
    color_hex: str = Field(pattern=r"^#[0-9a-fA-F]{6}$")
    linestyle: LineStyle
    marker: MarkerStyle
    semantic_label: str = Field(min_length=1)

    @model_validator(mode="after")
    def validate_finite_values(self) -> "SeriesSpec":
        """Ensure every telemetry sample value is finite."""
        for index, value in enumerate(self.values):
            if not math.isfinite(value):
                raise ValueError(
                    f"Series '{self.name}' contains non-finite value at index {index}."
                )
        return self


class TelemetryWorldState(BaseModel):
    """Complete deterministic world state for a multi-series telemetry chart task."""

    model_config = ConfigDict(strict=True, frozen=True)

    task_id: str = Field(min_length=1)
    seed: int
    difficulty: DifficultyTier
    theme: ThemeMode
    task_type: TaskType
    time_labels: list[str] = Field(min_length=2)
    series: list[SeriesSpec] = Field(min_length=2)
    alert_threshold: float
    safe_floor: float
    target_indices: tuple[int, int]
    twin_group_id: str | None = None
    twin_role: TwinRole = "base"

    @model_validator(mode="after")
    def validate_world_invariants(self) -> "TelemetryWorldState":
        """Enforce cross-field structural and mathematical invariants."""
        if not math.isfinite(self.alert_threshold):
            raise ValueError("alert_threshold must be finite.")
        if not math.isfinite(self.safe_floor):
            raise ValueError("safe_floor must be finite.")
        if self.alert_threshold <= self.safe_floor:
            raise ValueError("alert_threshold must be strictly greater than safe_floor.")

        expected_length = len(self.time_labels)
        if len(set(self.time_labels)) != expected_length:
            raise ValueError("time_labels must contain unique timestamps.")

        seen_names: set[str] = set()
        for spec in self.series:
            if len(spec.values) != expected_length:
                raise ValueError(
                    f"Series '{spec.name}' length ({len(spec.values)}) does not match "
                    f"time_labels length ({expected_length})."
                )
            if spec.name in seen_names:
                raise ValueError(f"Duplicate series name detected: '{spec.name}'.")
            seen_names.add(spec.name)

        series_count = len(self.series)
        idx_a, idx_b = self.target_indices
        if idx_a < 0 or idx_a >= series_count:
            raise ValueError(
                f"target_indices[0] ({idx_a}) out of bounds for {series_count} series."
            )
        if idx_b < 0 or idx_b >= series_count:
            raise ValueError(
                f"target_indices[1] ({idx_b}) out of bounds for {series_count} series."
            )
        if idx_a == idx_b:
            raise ValueError("target_indices must reference two distinct series.")

        return self


class SolverResult(BaseModel):
    """Exact mathematically computed ground truth and derivation trace."""

    model_config = ConfigDict(strict=True, frozen=True)

    exact_answer: int | str
    answer_type: AnswerType
    intermediate_steps: dict[str, object]

    @model_validator(mode="after")
    def validate_answer_type_consistency(self) -> "SolverResult":
        """Verify exact_answer runtime type matches declared answer_type."""
        if self.answer_type == "int":
            if isinstance(self.exact_answer, bool) or not isinstance(
                self.exact_answer, int
            ):
                raise ValueError("exact_answer must be an int when answer_type is 'int'.")
        elif self.answer_type == "str":
            if not isinstance(self.exact_answer, str):
                raise ValueError("exact_answer must be a str when answer_type is 'str'.")
        return self


class TaskRecord(BaseModel):
    """Immutable benchmark task record pairing world state, prompt, and ground truth."""

    model_config = ConfigDict(strict=True, frozen=True)

    world_state: TelemetryWorldState
    question: str = Field(min_length=1)
    allowed_choices: list[str] | None = None
    ground_truth: SolverResult
    world_state_sha256: str = Field(pattern=r"^[0-9a-f]{64}$")


class VLMOutputSchema(BaseModel):
    """Strict structured response contract expected from evaluated VLMs."""

    model_config = ConfigDict(strict=True, frozen=True)

    answer: int | str
    brief_evidence: str = Field(min_length=1)


class GradeResult(BaseModel):
    """Deterministic grading outcome with structured failure classification."""

    model_config = ConfigDict(strict=True, frozen=True)

    task_id: str = Field(min_length=1)
    is_correct: bool
    parsed_answer: int | str | None
    expected_answer: int | str
    failure_category: FailureCategory
    diagnostic_note: str = Field(min_length=1)

"""Deterministic mathematical solver for PulseGrid VTF telemetry world states."""

from pulsegrid.core.schemas import SolverResult, TelemetryWorldState


def _solve_curve_crossings(ws: TelemetryWorldState) -> SolverResult:
    """Count strict segment sign changes (d0 * d1 < 0) between target series."""
    idx_a, idx_b = ws.target_indices
    series_a = ws.series[idx_a]
    series_b = ws.series[idx_b]

    differences: list[float] = []
    for val_a, val_b in zip(series_a.values, series_b.values):
        differences.append(round(val_a - val_b, 6))

    crossing_intervals: list[str] = []
    crossing_indices: list[int] = []
    for step in range(len(differences) - 1):
        d0 = differences[step]
        d1 = differences[step + 1]
        if (d0 * d1) < 0.0:
            interval_label = f"{ws.time_labels[step]}->{ws.time_labels[step + 1]}"
            crossing_intervals.append(interval_label)
            crossing_indices.append(step)

    return SolverResult(
        exact_answer=len(crossing_intervals),
        answer_type="int",
        intermediate_steps={
            "series_a": series_a.name,
            "series_b": series_b.name,
            "differences": differences,
            "crossing_intervals": crossing_intervals,
            "crossing_indices": crossing_indices,
            "crossing_count": len(crossing_intervals),
        },
    )


def _solve_threshold_breach(ws: TelemetryWorldState) -> SolverResult:
    """Count timestamps where series_a > alert_threshold and series_b < safe_floor."""
    idx_a, idx_b = ws.target_indices
    series_a = ws.series[idx_a]
    series_b = ws.series[idx_b]

    matching_timestamps: list[str] = []
    matching_indices: list[int] = []
    for idx, label in enumerate(ws.time_labels):
        above_alert = series_a.values[idx] > ws.alert_threshold
        below_floor = series_b.values[idx] < ws.safe_floor
        if above_alert and below_floor:
            matching_timestamps.append(label)
            matching_indices.append(idx)

    return SolverResult(
        exact_answer=len(matching_timestamps),
        answer_type="int",
        intermediate_steps={
            "series_a": series_a.name,
            "series_b": series_b.name,
            "alert_threshold": ws.alert_threshold,
            "safe_floor": ws.safe_floor,
            "matching_timestamps": matching_timestamps,
            "matching_indices": matching_indices,
            "breach_count": len(matching_timestamps),
        },
    )


def _solve_counterfactual_peak(ws: TelemetryWorldState) -> SolverResult:
    """Identify the series name with the highest maximum value across all timestamps."""
    per_series_max: dict[str, float] = {}
    best_name = ws.series[0].name
    best_value = max(ws.series[0].values)
    best_timestamp = ws.time_labels[ws.series[0].values.index(best_value)]
    per_series_max[best_name] = best_value

    for spec in ws.series[1:]:
        series_max = max(spec.values)
        per_series_max[spec.name] = series_max
        if series_max > best_value:
            best_value = series_max
            best_name = spec.name
            best_timestamp = ws.time_labels[spec.values.index(series_max)]

    return SolverResult(
        exact_answer=best_name,
        answer_type="str",
        intermediate_steps={
            "per_series_max": per_series_max,
            "winning_series": best_name,
            "winning_peak": best_value,
            "peak_timestamp": best_timestamp,
        },
    )


def solve_world_state(ws: TelemetryWorldState) -> SolverResult:
    """Compute exact mathematical ground truth directly from TelemetryWorldState."""
    if ws.task_type == "curve_crossings":
        return _solve_curve_crossings(ws)
    if ws.task_type == "threshold_breach":
        return _solve_threshold_breach(ws)
    if ws.task_type == "counterfactual_peak":
        return _solve_counterfactual_peak(ws)
    raise ValueError(f"Unsupported task_type: {ws.task_type}")

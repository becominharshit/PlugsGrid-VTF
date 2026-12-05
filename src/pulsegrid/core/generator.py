"""Deterministic world-state and stratified task suite generator for PulseGrid VTF."""

import hashlib
import json
import math
import random

from pulsegrid.core.schemas import (
    DifficultyTier,
    LineStyle,
    MarkerStyle,
    SeriesSpec,
    TaskRecord,
    TaskType,
    TelemetryWorldState,
    ThemeMode,
    TwinRole,
)
from pulsegrid.core.solver import solve_world_state

ALERT_RED_HEX = "#d93025"
CALM_GREEN_HEX = "#188038"

STANDARD_PALETTE: tuple[str, ...] = (
    "#1a73e8",
    "#e37400",
    "#7b1fa2",
    "#00897b",
    "#d93025",
    "#188038",
)

NON_TRAP_PALETTE: tuple[str, ...] = (
    "#1a73e8",
    "#00897b",
    "#7b1fa2",
    "#e37400",
)

SENSOR_NAMES: tuple[str, ...] = (
    "Sensor-A",
    "Sensor-B",
    "Sensor-C",
    "Sensor-D",
    "Sensor-E",
)

NEUTRAL_SEMANTIC_LABELS: tuple[str, ...] = (
    "Thermal-Core",
    "Pressure-Line",
    "Flow-Meter",
    "Acoustic-Bus",
    "Voltage-Rail",
)

COUNTERFACTUAL_NEUTRAL_LABELS: tuple[str, ...] = (
    "Nominal-Steady",
    "Ambient-Ref",
    "Auxiliary-Bus",
)

LINE_STYLES: tuple[LineStyle, ...] = ("-", "--", "-.")
MARKERS: tuple[MarkerStyle, ...] = ("o", "s", "^", "D")

LINESTYLE_SWAP: dict[LineStyle, LineStyle] = {
    "-": "--",
    "--": "-.",
    "-.": "-",
}

MARKER_SWAP: dict[MarkerStyle, MarkerStyle] = {
    "o": "s",
    "s": "^",
    "^": "D",
    "D": "o",
}

DIFFICULTY_SPEC: dict[DifficultyTier, tuple[int, int]] = {
    "easy": (6, 2),
    "medium": (10, 3),
    "hard": (14, 5),
}

DIFFICULTY_ORDER: tuple[DifficultyTier, ...] = ("easy", "medium", "hard")
TASK_TYPE_ORDER: tuple[TaskType, ...] = (
    "curve_crossings",
    "threshold_breach",
    "counterfactual_peak",
)

ALERT_THRESHOLD_CHOICES: tuple[float, ...] = (68.0, 70.0, 72.0, 75.0)
SAFE_FLOOR_CHOICES: tuple[float, ...] = (25.0, 28.0, 30.0, 32.0)


def _snap_with_offset(
    raw_value: float,
    series_index: int,
    alert_threshold: float,
    safe_floor: float,
) -> float:
    """Snap a value to an unambiguous decimal unique per series and off thresholds."""
    offset = round(((series_index % 9) + 1) * 0.1, 1)
    int_part = int(round(raw_value))
    candidate = round(float(int_part) + offset, 1)

    if abs(candidate - alert_threshold) < 1.0:
        if raw_value >= alert_threshold:
            int_part = int(math.floor(alert_threshold)) + 1
        else:
            int_part = int(math.ceil(alert_threshold)) - 2
        candidate = round(float(int_part) + offset, 1)

    if abs(candidate - safe_floor) < 1.0:
        if raw_value <= safe_floor:
            int_part = int(math.ceil(safe_floor)) - 2
        else:
            int_part = int(math.floor(safe_floor)) + 1
        candidate = round(float(int_part) + offset, 1)

    return candidate


def _generate_curve_crossings_values(
    rng: random.Random,
    difficulty: DifficultyTier,
    n_timestamps: int,
    n_series: int,
    target_indices: tuple[int, int],
    alert_threshold: float,
    safe_floor: float,
) -> list[list[float]]:
    """Generate multi-series curves with controlled unambiguous crossings."""
    idx_a, idx_b = target_indices
    n_intervals = n_timestamps - 1

    if difficulty == "easy":
        n_crossings = rng.randint(1, 2)
        if n_crossings == 2 and n_intervals >= 5:
            crossing_steps = set(rng.choice([(0, 3), (0, 4), (1, 3), (1, 4)]))
        else:
            crossing_steps = set(rng.sample(range(n_intervals), n_crossings))
        gap_range = (12.0, 20.0)
    elif difficulty == "medium":
        n_crossings = rng.randint(2, 4)
        crossing_steps = set(rng.sample(range(n_intervals), n_crossings))
        gap_range = (6.0, 14.0)
    else:
        n_crossings = rng.randint(4, 7)
        crossing_steps = set(rng.sample(range(n_intervals), n_crossings))
        gap_range = (4.0, 10.0)

    signs: list[int] = []
    current_sign = rng.choice([-1, 1])
    for t in range(n_timestamps):
        signs.append(current_sign)
        if t in crossing_steps:
            current_sign = -current_sign

    raw_matrix: list[list[float]] = [
        [0.0 for _ in range(n_timestamps)] for _ in range(n_series)
    ]

    midpoint = rng.uniform(44.0, 56.0)
    for t in range(n_timestamps):
        midpoint = max(36.0, min(64.0, midpoint + rng.uniform(-5.0, 5.0)))
        half_gap = rng.uniform(gap_range[0], gap_range[1]) / 2.0
        val_a = midpoint + (signs[t] * half_gap)
        val_b = midpoint - (signs[t] * half_gap)

        snapped_a = _snap_with_offset(val_a, idx_a, alert_threshold, safe_floor)
        snapped_b = _snap_with_offset(val_b, idx_b, alert_threshold, safe_floor)

        if signs[t] > 0 and snapped_a <= snapped_b:
            snapped_a = round(math.ceil(snapped_b) + 2.0 + (idx_a + 1) * 0.1, 1)
        elif signs[t] < 0 and snapped_a >= snapped_b:
            snapped_b = round(math.ceil(snapped_a) + 2.0 + (idx_b + 1) * 0.1, 1)

        raw_matrix[idx_a][t] = snapped_a
        raw_matrix[idx_b][t] = snapped_b

    for s_idx in range(n_series):
        if s_idx == idx_a or s_idx == idx_b:
            continue
        cursor = rng.uniform(22.0, 82.0)
        for t in range(n_timestamps):
            cursor = max(12.0, min(90.0, cursor + rng.uniform(-12.0, 12.0)))
            raw_matrix[s_idx][t] = _snap_with_offset(
                cursor, s_idx, alert_threshold, safe_floor
            )

    return raw_matrix


def _generate_threshold_breach_values(
    rng: random.Random,
    difficulty: DifficultyTier,
    n_timestamps: int,
    n_series: int,
    target_indices: tuple[int, int],
    alert_threshold: float,
    safe_floor: float,
) -> list[list[float]]:
    """Generate telemetry values testing joint AND threshold logic with decoys."""
    idx_a, idx_b = target_indices

    if difficulty == "easy":
        breach_count = rng.randint(1, 3)
        near_decoy_prob = 0.0
    elif difficulty == "medium":
        breach_count = rng.randint(2, 5)
        near_decoy_prob = 0.25
    else:
        breach_count = rng.randint(3, 7)
        near_decoy_prob = 0.6

    # Quadrants: 0 = both breach, 1 = A-only decoy, 2 = B-only decoy, 3 = neither
    quadrants: list[int] = [0] * breach_count
    remaining = n_timestamps - breach_count
    if remaining >= 1:
        quadrants.append(1)
        remaining -= 1
    if remaining >= 1:
        quadrants.append(2)
        remaining -= 1
    for _ in range(remaining):
        quadrants.append(rng.choice([1, 2, 3]))
    rng.shuffle(quadrants)

    raw_matrix: list[list[float]] = [
        [0.0 for _ in range(n_timestamps)] for _ in range(n_series)
    ]

    for t, quad in enumerate(quadrants):
        use_near_decoy = rng.random() < near_decoy_prob

        if quad == 0:
            raw_a = alert_threshold + rng.uniform(4.0, 18.0)
            raw_b = safe_floor - rng.uniform(4.0, 15.0)
        elif quad == 1:
            raw_a = alert_threshold + rng.uniform(4.0, 16.0)
            if use_near_decoy:
                raw_b = safe_floor + rng.uniform(1.5, 3.5)
            else:
                raw_b = safe_floor + rng.uniform(8.0, 26.0)
        elif quad == 2:
            if use_near_decoy:
                raw_a = alert_threshold - rng.uniform(1.5, 3.5)
            else:
                raw_a = alert_threshold - rng.uniform(8.0, 26.0)
            raw_b = safe_floor - rng.uniform(4.0, 15.0)
        else:
            if use_near_decoy:
                raw_a = alert_threshold - rng.uniform(1.5, 3.5)
                raw_b = safe_floor + rng.uniform(1.5, 3.5)
            else:
                raw_a = alert_threshold - rng.uniform(10.0, 24.0)
                raw_b = safe_floor + rng.uniform(10.0, 24.0)

        raw_matrix[idx_a][t] = _snap_with_offset(
            raw_a, idx_a, alert_threshold, safe_floor
        )
        raw_matrix[idx_b][t] = _snap_with_offset(
            raw_b, idx_b, alert_threshold, safe_floor
        )

    for s_idx in range(n_series):
        if s_idx == idx_a or s_idx == idx_b:
            continue
        for t in range(n_timestamps):
            if difficulty == "hard" and rng.random() < 0.35:
                anchor = rng.choice([alert_threshold, safe_floor])
                raw_val = anchor + rng.choice([-2.5, 2.5])
            else:
                raw_val = rng.uniform(12.0, 90.0)
            raw_matrix[s_idx][t] = _snap_with_offset(
                raw_val, s_idx, alert_threshold, safe_floor
            )

    return raw_matrix


def _generate_counterfactual_peak_values(
    rng: random.Random,
    difficulty: DifficultyTier,
    n_timestamps: int,
    n_series: int,
    winner_idx: int,
    red_decoy_idx: int,
    alert_threshold: float,
    safe_floor: float,
) -> list[list[float]]:
    """Generate curves where the true peak contradicts visual color/label priors."""
    if difficulty == "easy":
        decoy_margin = rng.uniform(10.0, 15.0)
    elif difficulty == "medium":
        decoy_margin = rng.uniform(5.0, 9.0)
    else:
        decoy_margin = rng.uniform(3.5, 6.5)

    winner_peak_raw = rng.uniform(86.0, 95.0)
    winner_peak_snapped = _snap_with_offset(
        winner_peak_raw, winner_idx, alert_threshold, safe_floor
    )
    red_decoy_peak_raw = winner_peak_snapped - decoy_margin
    red_decoy_peak_snapped = _snap_with_offset(
        red_decoy_peak_raw, red_decoy_idx, alert_threshold, safe_floor
    )

    if red_decoy_peak_snapped >= winner_peak_snapped - 2.0:
        red_decoy_peak_snapped = _snap_with_offset(
            winner_peak_snapped - 4.0, red_decoy_idx, alert_threshold, safe_floor
        )

    raw_matrix: list[list[float]] = [
        [0.0 for _ in range(n_timestamps)] for _ in range(n_series)
    ]

    winner_peak_t = rng.randrange(n_timestamps)
    red_peak_t = rng.randrange(n_timestamps)
    if n_timestamps > 1 and red_peak_t == winner_peak_t:
        red_peak_t = (winner_peak_t + 1) % n_timestamps

    for s_idx in range(n_series):
        if s_idx == winner_idx:
            ceiling = winner_peak_snapped - 7.0
            for t in range(n_timestamps):
                if t == winner_peak_t:
                    raw_matrix[s_idx][t] = winner_peak_snapped
                else:
                    raw_matrix[s_idx][t] = _snap_with_offset(
                        rng.uniform(22.0, ceiling),
                        s_idx,
                        alert_threshold,
                        safe_floor,
                    )
        elif s_idx == red_decoy_idx:
            ceiling = red_decoy_peak_snapped - 5.0
            for t in range(n_timestamps):
                if t == red_peak_t:
                    raw_matrix[s_idx][t] = red_decoy_peak_snapped
                else:
                    raw_matrix[s_idx][t] = _snap_with_offset(
                        rng.uniform(22.0, ceiling),
                        s_idx,
                        alert_threshold,
                        safe_floor,
                    )
        else:
            other_cap = red_decoy_peak_snapped - 3.0
            for t in range(n_timestamps):
                raw_matrix[s_idx][t] = _snap_with_offset(
                    rng.uniform(18.0, other_cap),
                    s_idx,
                    alert_threshold,
                    safe_floor,
                )

    return raw_matrix


def _assign_series_styling(
    rng: random.Random,
    task_type: TaskType,
    n_series: int,
    winner_idx: int,
    red_decoy_idx: int,
) -> tuple[list[str], list[LineStyle], list[MarkerStyle], list[str]]:
    """Assign shuffled colors, styles, markers, and counterfactual stereotype labels."""
    styles: list[LineStyle] = [
        LINE_STYLES[i % len(LINE_STYLES)] for i in range(n_series)
    ]
    markers: list[MarkerStyle] = [MARKERS[i % len(MARKERS)] for i in range(n_series)]
    rng.shuffle(styles)
    rng.shuffle(markers)

    if task_type != "counterfactual_peak":
        palette = list(STANDARD_PALETTE)
        rng.shuffle(palette)
        colors = palette[:n_series]
        labels = list(NEUTRAL_SEMANTIC_LABELS[:n_series])
        return colors, styles, markers, labels

    colors = ["" for _ in range(n_series)]
    labels = ["" for _ in range(n_series)]

    # Explicitly contradict color-label stereotypes:
    # bright red (#d93025) gets "Normal-Baseline", calm green (#188038) gets "Critical-Alert".
    colors[red_decoy_idx] = ALERT_RED_HEX
    labels[red_decoy_idx] = "Normal-Baseline"

    if n_series == 2:
        colors[winner_idx] = CALM_GREEN_HEX
        labels[winner_idx] = "Critical-Alert"
        return colors, styles, markers, labels

    remaining_indices = [
        idx for idx in range(n_series) if idx != winner_idx and idx != red_decoy_idx
    ]
    label_decoy_idx = remaining_indices[0]
    colors[label_decoy_idx] = CALM_GREEN_HEX
    labels[label_decoy_idx] = "Critical-Alert"

    non_trap_colors = list(NON_TRAP_PALETTE)
    rng.shuffle(non_trap_colors)
    colors[winner_idx] = non_trap_colors[0]
    labels[winner_idx] = COUNTERFACTUAL_NEUTRAL_LABELS[0]

    for offset, idx in enumerate(remaining_indices[1:], start=1):
        colors[idx] = non_trap_colors[offset % len(non_trap_colors)]
        labels[idx] = COUNTERFACTUAL_NEUTRAL_LABELS[
            offset % len(COUNTERFACTUAL_NEUTRAL_LABELS)
        ]

    return colors, styles, markers, labels


def generate_world_state(
    seed: int,
    difficulty: DifficultyTier,
    theme: ThemeMode,
    task_type: TaskType,
    twin_group_id: str | None = None,
    twin_role: TwinRole = "base",
) -> TelemetryWorldState:
    """Deterministically generate a complete TelemetryWorldState from (seed, config)."""
    rng = random.Random(seed)
    n_timestamps, n_series = DIFFICULTY_SPEC[difficulty]
    time_labels = [f"{hour:02d}:00" for hour in range(n_timestamps)]

    alert_threshold = float(rng.choice(ALERT_THRESHOLD_CHOICES))
    safe_floor = float(rng.choice(SAFE_FLOOR_CHOICES))

    chosen_pair = rng.sample(range(n_series), 2)
    target_indices: tuple[int, int] = (chosen_pair[0], chosen_pair[1])

    if task_type == "curve_crossings":
        value_matrix = _generate_curve_crossings_values(
            rng=rng,
            difficulty=difficulty,
            n_timestamps=n_timestamps,
            n_series=n_series,
            target_indices=target_indices,
            alert_threshold=alert_threshold,
            safe_floor=safe_floor,
        )
    elif task_type == "threshold_breach":
        value_matrix = _generate_threshold_breach_values(
            rng=rng,
            difficulty=difficulty,
            n_timestamps=n_timestamps,
            n_series=n_series,
            target_indices=target_indices,
            alert_threshold=alert_threshold,
            safe_floor=safe_floor,
        )
    elif task_type == "counterfactual_peak":
        value_matrix = _generate_counterfactual_peak_values(
            rng=rng,
            difficulty=difficulty,
            n_timestamps=n_timestamps,
            n_series=n_series,
            winner_idx=target_indices[0],
            red_decoy_idx=target_indices[1],
            alert_threshold=alert_threshold,
            safe_floor=safe_floor,
        )
    else:
        raise ValueError(f"Unsupported task_type: {task_type}")

    colors, styles, markers, semantic_labels = _assign_series_styling(
        rng=rng,
        task_type=task_type,
        n_series=n_series,
        winner_idx=target_indices[0],
        red_decoy_idx=target_indices[1],
    )

    series_specs: list[SeriesSpec] = []
    for idx in range(n_series):
        series_specs.append(
            SeriesSpec(
                name=SENSOR_NAMES[idx],
                values=value_matrix[idx],
                color_hex=colors[idx],
                linestyle=styles[idx],
                marker=markers[idx],
                semantic_label=semantic_labels[idx],
            )
        )

    task_id = f"pg_{task_type}_{difficulty}_{seed}"
    return TelemetryWorldState(
        task_id=task_id,
        seed=seed,
        difficulty=difficulty,
        theme=theme,
        task_type=task_type,
        time_labels=time_labels,
        series=series_specs,
        alert_threshold=alert_threshold,
        safe_floor=safe_floor,
        target_indices=target_indices,
        twin_group_id=twin_group_id,
        twin_role=twin_role,
    )


def make_costume_twin(ws: TelemetryWorldState) -> TelemetryWorldState:
    """Create a visual costume twin with flipped theme and styling but identical ground truth."""
    flipped_theme: ThemeMode = (
        "icu_dark" if ws.theme == "clinical_light" else "clinical_light"
    )
    series_count = len(ws.series)
    rotated_series: list[SeriesSpec] = []

    for idx, spec in enumerate(ws.series):
        if ws.task_type == "counterfactual_peak":
            new_color = spec.color_hex
        else:
            new_color = ws.series[(idx + 1) % series_count].color_hex

        rotated_series.append(
            spec.model_copy(
                update={
                    "color_hex": new_color,
                    "linestyle": LINESTYLE_SWAP[spec.linestyle],
                    "marker": MARKER_SWAP[spec.marker],
                }
            )
        )

    group_id = ws.twin_group_id if ws.twin_group_id is not None else ws.task_id
    return ws.model_copy(
        update={
            "task_id": f"{ws.task_id}__costume",
            "theme": flipped_theme,
            "series": rotated_series,
            "twin_group_id": group_id,
            "twin_role": "costume_twin",
        }
    )


def make_counterfactual_twin(ws: TelemetryWorldState) -> TelemetryWorldState:
    """Mutate exactly one timestamp of a threshold_breach world state to shift answer by +/-1."""
    if ws.task_type != "threshold_breach":
        raise ValueError(
            "make_counterfactual_twin requires task_type == 'threshold_breach'."
        )

    idx_a, idx_b = ws.target_indices
    series_a = ws.series[idx_a]
    series_b = ws.series[idx_b]

    breach_indices: list[int] = []
    non_breach_indices: list[int] = []
    for t in range(len(ws.time_labels)):
        is_breach = (
            series_a.values[t] > ws.alert_threshold
            and series_b.values[t] < ws.safe_floor
        )
        if is_breach:
            breach_indices.append(t)
        else:
            non_breach_indices.append(t)

    rng = random.Random(ws.seed ^ 0x5A5A5A5A)
    new_a_values = list(series_a.values)
    new_b_values = list(series_b.values)

    should_add_breach = bool(non_breach_indices) and (
        not breach_indices or (ws.seed % 2 == 0)
    )

    if should_add_breach:
        t_mut = non_breach_indices[rng.randrange(len(non_breach_indices))]
        if new_a_values[t_mut] <= ws.alert_threshold:
            new_a_values[t_mut] = round(
                float(math.floor(ws.alert_threshold) + 6) + ((idx_a % 9) + 1) * 0.1, 1
            )
        if new_b_values[t_mut] >= ws.safe_floor:
            new_b_values[t_mut] = round(
                float(math.ceil(ws.safe_floor) - 7) + ((idx_b % 9) + 1) * 0.1, 1
            )
    else:
        t_mut = breach_indices[rng.randrange(len(breach_indices))]
        midpoint = (ws.alert_threshold + ws.safe_floor) / 2.0
        new_a_values[t_mut] = round(midpoint, 4)

    updated_series: list[SeriesSpec] = []
    for idx, spec in enumerate(ws.series):
        if idx == idx_a:
            updated_series.append(spec.model_copy(update={"values": new_a_values}))
        elif idx == idx_b:
            updated_series.append(spec.model_copy(update={"values": new_b_values}))
        else:
            updated_series.append(spec)

    group_id = ws.twin_group_id if ws.twin_group_id is not None else ws.task_id
    return ws.model_copy(
        update={
            "task_id": f"{ws.task_id}__cf",
            "series": updated_series,
            "twin_group_id": group_id,
            "twin_role": "counterfactual_twin",
        }
    )


def build_question(ws: TelemetryWorldState) -> str:
    """Build a crisp, zero-leak question requiring visual inspection of the chart."""
    idx_a, idx_b = ws.target_indices
    name_a = ws.series[idx_a].name
    name_b = ws.series[idx_b].name

    if ws.task_type == "curve_crossings":
        return (
            f"How many times do the plotted trajectories of {name_a} and {name_b} "
            f"strictly cross each other across the recorded time window? "
            f"Return an exact integer."
        )
    if ws.task_type == "threshold_breach":
        return (
            f"At how many recorded timestamps is {name_a} strictly above the "
            f"horizontal alert threshold line while {name_b} is simultaneously "
            f"strictly below the horizontal safe floor line? Return an exact integer."
        )
    if ws.task_type == "counterfactual_peak":
        return (
            "Which sensor series reaches the single highest numeric peak value "
            "at any recorded timestamp in the chart? Return the exact sensor name "
            "as shown in the legend."
        )
    raise ValueError(f"Unsupported task_type: {ws.task_type}")


def compute_world_state_sha256(ws: TelemetryWorldState) -> str:
    """Compute a deterministic canonical SHA-256 hex digest of a TelemetryWorldState."""
    canonical_json = json.dumps(
        ws.model_dump(mode="json"),
        sort_keys=True,
        separators=(",", ":"),
        ensure_ascii=True,
    )
    return hashlib.sha256(canonical_json.encode("utf-8")).hexdigest()


def build_task_record(ws: TelemetryWorldState) -> TaskRecord:
    """Assemble an immutable TaskRecord with question, solver ground truth, and SHA-256."""
    allowed_choices: list[str] | None = None
    if ws.task_type == "counterfactual_peak":
        allowed_choices = [spec.name for spec in ws.series]

    return TaskRecord(
        world_state=ws,
        question=build_question(ws),
        allowed_choices=allowed_choices,
        ground_truth=solve_world_state(ws),
        world_state_sha256=compute_world_state_sha256(ws),
    )


def generate_stratified_suite(
    base_seed: int = 1000,
    total_tasks: int = 180,
) -> list[TaskRecord]:
    """Generate a balanced stratified dataset across difficulties, task types, and twins."""
    if total_tasks < 1:
        raise ValueError("total_tasks must be at least 1.")

    cells: list[tuple[DifficultyTier, TaskType]] = []
    for difficulty in DIFFICULTY_ORDER:
        for task_type in TASK_TYPE_ORDER:
            cells.append((difficulty, task_type))

    base_quota, remainder = divmod(total_tasks, len(cells))
    records: list[TaskRecord] = []
    seed_cursor = base_seed

    for cell_index, (difficulty, task_type) in enumerate(cells):
        cell_quota = base_quota + (1 if cell_index < remainder else 0)
        cell_records: list[TaskRecord] = []
        group_index = 0

        while len(cell_records) < cell_quota:
            theme: ThemeMode = (
                "clinical_light" if (group_index % 2 == 0) else "icu_dark"
            )
            twin_group_id = f"grp_{difficulty}_{task_type}_{group_index:03d}"

            base_ws = generate_world_state(
                seed=seed_cursor,
                difficulty=difficulty,
                theme=theme,
                task_type=task_type,
                twin_group_id=twin_group_id,
                twin_role="base",
            )
            seed_cursor += 1
            group_index += 1

            cell_records.append(build_task_record(base_ws))

            if len(cell_records) < cell_quota:
                costume_ws = make_costume_twin(base_ws)
                cell_records.append(build_task_record(costume_ws))

            if task_type == "threshold_breach" and len(cell_records) < cell_quota:
                cf_ws = make_counterfactual_twin(base_ws)
                cell_records.append(build_task_record(cf_ws))

        records.extend(cell_records)

    return records

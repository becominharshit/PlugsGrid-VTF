"""Post-render visual sanity and layout verification for PulseGrid VTF."""

import io
import math
from typing import TYPE_CHECKING

import numpy as np
from PIL import Image, UnidentifiedImageError
from pydantic import BaseModel, ConfigDict, Field

from pulsegrid.core.schemas import TelemetryWorldState

if TYPE_CHECKING:
    from matplotlib.axes import Axes
    from matplotlib.figure import Figure
    from matplotlib.transforms import Bbox

EXPECTED_IMAGE_SIZE: tuple[int, int] = (768, 512)
DEFAULT_MIN_CONTRAST_STD: float = 12.0
MIN_CENTER_STD: float = 5.0
MIN_CENTER_DYNAMIC_RANGE: float = 20.0
MIN_BORDER_CENTER_MAX_DIFF: float = 30.0
MIN_BORDER_CENTER_MEAN_DIFF: float = 2.0
BORDER_STRIP_PX: int = 12


class SanityCheckResult(BaseModel):
    """Immutable post-render visual sanity verification verdict."""

    model_config = ConfigDict(strict=True, frozen=True)

    passed: bool
    width: int = Field(ge=0)
    height: int = Field(ge=0)
    contrast_std: float = Field(ge=0.0)
    checks: dict[str, bool]
    failure_reasons: list[str]


def _is_bbox_within_canvas(
    bbox: "Bbox",
    canvas_width: float,
    canvas_height: float,
) -> bool:
    """Return True iff every corner of bbox lies strictly inside [0, W] x [0, H]."""
    coords = (bbox.x0, bbox.y0, bbox.x1, bbox.y1)
    for coord in coords:
        if not math.isfinite(coord):
            return False

    return (
        bbox.x0 >= 0.0
        and bbox.y0 >= 0.0
        and bbox.x1 <= canvas_width
        and bbox.y1 <= canvas_height
    )


def _bboxes_overlap(box_a: "Bbox", box_b: "Bbox") -> bool:
    """Return True iff two axis-aligned bounding boxes have strictly positive overlap."""
    horizontal_overlap = box_a.x0 < box_b.x1 and box_a.x1 > box_b.x0
    vertical_overlap = box_a.y0 < box_b.y1 and box_a.y1 > box_b.y0
    return horizontal_overlap and vertical_overlap


def _format_bbox(bbox: "Bbox") -> str:
    """Format a bounding box into a deterministic diagnostic coordinate string."""
    return (
        f"[x0={bbox.x0:.1f}, y0={bbox.y0:.1f}, "
        f"x1={bbox.x1:.1f}, y1={bbox.y1:.1f}]"
    )


def _is_tick_in_limits(tick_value: float, limit_a: float, limit_b: float) -> bool:
    """Return True iff a tick coordinate falls inside the visible axis limits."""
    low = min(limit_a, limit_b) - 1e-9
    high = max(limit_a, limit_b) + 1e-9
    return low <= tick_value <= high


def verify_figure_layout(fig: "Figure", ax: "Axes") -> tuple[bool, list[str]]:
    """Inspect rendered artist bounding boxes for canvas clipping and title-legend overlap."""
    fig.canvas.draw()
    renderer = fig.canvas.get_renderer()
    canvas_width_int, canvas_height_int = fig.canvas.get_width_height()
    canvas_width = float(canvas_width_int)
    canvas_height = float(canvas_height_int)

    errors: list[str] = []
    title_bboxes: list[tuple[str, "Bbox"]] = []

    if ax.title.get_visible() and ax.title.get_text().strip():
        title_bbox = ax.title.get_window_extent(renderer=renderer)
        title_bboxes.append(("axes title", title_bbox))
        if not _is_bbox_within_canvas(title_bbox, canvas_width, canvas_height):
            errors.append(
                f"Axes title clipped outside canvas [0, {canvas_width:.0f}] x "
                f"[0, {canvas_height:.0f}]: {_format_bbox(title_bbox)}."
            )

    suptitle = getattr(fig, "_suptitle", None)
    if suptitle is not None and suptitle.get_visible() and suptitle.get_text().strip():
        suptitle_bbox = suptitle.get_window_extent(renderer=renderer)
        title_bboxes.append(("figure suptitle", suptitle_bbox))
        if not _is_bbox_within_canvas(suptitle_bbox, canvas_width, canvas_height):
            errors.append(
                f"Figure suptitle clipped outside canvas [0, {canvas_width:.0f}] x "
                f"[0, {canvas_height:.0f}]: {_format_bbox(suptitle_bbox)}."
            )

    legend = ax.get_legend()
    if legend is not None and legend.get_visible():
        legend_bbox = legend.get_window_extent(renderer=renderer)
        if not _is_bbox_within_canvas(legend_bbox, canvas_width, canvas_height):
            errors.append(
                f"Legend clipped outside canvas [0, {canvas_width:.0f}] x "
                f"[0, {canvas_height:.0f}]: {_format_bbox(legend_bbox)}."
            )
        for title_name, title_bbox in title_bboxes:
            if _bboxes_overlap(legend_bbox, title_bbox):
                errors.append(
                    f"Legend {_format_bbox(legend_bbox)} overlaps "
                    f"{title_name} {_format_bbox(title_bbox)}."
                )

    axis_labels = (
        ("x-axis label", ax.xaxis.label),
        ("y-axis label", ax.yaxis.label),
    )
    for label_name, artist in axis_labels:
        if artist.get_visible() and artist.get_text().strip():
            label_bbox = artist.get_window_extent(renderer=renderer)
            if not _is_bbox_within_canvas(label_bbox, canvas_width, canvas_height):
                errors.append(
                    f"{label_name} clipped outside canvas [0, {canvas_width:.0f}] x "
                    f"[0, {canvas_height:.0f}]: {_format_bbox(label_bbox)}."
                )

    x_low, x_high = ax.get_xlim()
    for tick_val, tick_label in zip(ax.get_xticks(), ax.get_xticklabels()):
        if not _is_tick_in_limits(float(tick_val), float(x_low), float(x_high)):
            continue
        if tick_label.get_visible() and tick_label.get_text().strip():
            tick_bbox = tick_label.get_window_extent(renderer=renderer)
            if not _is_bbox_within_canvas(tick_bbox, canvas_width, canvas_height):
                errors.append(
                    f"X tick label '{tick_label.get_text()}' clipped outside canvas: "
                    f"{_format_bbox(tick_bbox)}."
                )

    y_low, y_high = ax.get_ylim()
    for tick_val, tick_label in zip(ax.get_yticks(), ax.get_yticklabels()):
        if not _is_tick_in_limits(float(tick_val), float(y_low), float(y_high)):
            continue
        if tick_label.get_visible() and tick_label.get_text().strip():
            tick_bbox = tick_label.get_window_extent(renderer=renderer)
            if not _is_bbox_within_canvas(tick_bbox, canvas_width, canvas_height):
                errors.append(
                    f"Y tick label '{tick_label.get_text()}' clipped outside canvas: "
                    f"{_format_bbox(tick_bbox)}."
                )

    for text_artist in ax.texts:
        if text_artist.get_visible() and text_artist.get_text().strip():
            text_bbox = text_artist.get_window_extent(renderer=renderer)
            if not _is_bbox_within_canvas(text_bbox, canvas_width, canvas_height):
                errors.append(
                    f"Annotation '{text_artist.get_text()}' clipped outside canvas: "
                    f"{_format_bbox(text_bbox)}."
                )

    return (len(errors) == 0), errors


def _extract_border_pixels(rgb_array: np.ndarray, strip_px: int) -> np.ndarray:
    """Extract outer border pixel strips (top, bottom, left, right) as an (N, 3) array."""
    height, width, _ = rgb_array.shape
    band_h = max(1, min(strip_px, height // 4))
    band_w = max(1, min(strip_px, width // 4))

    top_strip = rgb_array[:band_h, :, :].reshape(-1, 3)
    bottom_strip = rgb_array[height - band_h :, :, :].reshape(-1, 3)
    left_strip = rgb_array[band_h : height - band_h, :band_w, :].reshape(-1, 3)
    right_strip = rgb_array[band_h : height - band_h, width - band_w :, :].reshape(
        -1, 3
    )

    return np.concatenate([top_strip, bottom_strip, left_strip, right_strip], axis=0)


def _extract_center_crop(rgb_array: np.ndarray) -> np.ndarray:
    """Extract the central chart plotting region (20%..80% H, 15%..85% W)."""
    height, width, _ = rgb_array.shape
    row_start = int(height * 0.20)
    row_end = max(row_start + 1, int(height * 0.80))
    col_start = int(width * 0.15)
    col_end = max(col_start + 1, int(width * 0.85))
    return rgb_array[row_start:row_end, col_start:col_end, :]


def verify_png_sanity(
    png_bytes: bytes,
    expected_size: tuple[int, int] = EXPECTED_IMAGE_SIZE,
    min_contrast_std: float = DEFAULT_MIN_CONTRAST_STD,
    layout_ok: bool = True,
    layout_errors: list[str] | None = None,
) -> SanityCheckResult:
    """Validate rendered PNG dimensions, RGB contrast, center/border content, and layout."""
    normalized_layout_errors = list(layout_errors) if layout_errors is not None else []
    effective_layout_ok = bool(layout_ok) and len(normalized_layout_errors) == 0

    failure_reasons: list[str] = []
    if not layout_ok and not normalized_layout_errors:
        failure_reasons.append("Figure layout check reported failure without details.")
    failure_reasons.extend(normalized_layout_errors)

    if not png_bytes:
        failure_reasons.insert(0, "PNG byte payload is empty.")
        return SanityCheckResult(
            passed=False,
            width=0,
            height=0,
            contrast_std=0.0,
            checks={
                "valid_png": False,
                "exact_dimensions": False,
                "sufficient_contrast": False,
                "non_uniform_center": False,
                "border_center_distinct": False,
                "layout_ok": effective_layout_ok,
            },
            failure_reasons=failure_reasons,
        )

    try:
        with Image.open(io.BytesIO(png_bytes)) as image:
            image.load()
            actual_width, actual_height = image.size
            rgb_image = image.convert("RGB")
            rgb_array = np.asarray(rgb_image, dtype=np.float64)
    except (UnidentifiedImageError, OSError, ValueError) as exc:
        failure_reasons.insert(0, f"Failed to decode PNG payload: {exc}")
        return SanityCheckResult(
            passed=False,
            width=0,
            height=0,
            contrast_std=0.0,
            checks={
                "valid_png": False,
                "exact_dimensions": False,
                "sufficient_contrast": False,
                "non_uniform_center": False,
                "border_center_distinct": False,
                "layout_ok": effective_layout_ok,
            },
            failure_reasons=failure_reasons,
        )

    exact_dimensions = (actual_width, actual_height) == expected_size
    if not exact_dimensions:
        failure_reasons.append(
            f"Expected PNG dimensions {expected_size[0]}x{expected_size[1]}, "
            f"got {actual_width}x{actual_height}."
        )

    contrast_std = float(np.std(rgb_array))
    sufficient_contrast = contrast_std >= float(min_contrast_std)
    if not sufficient_contrast:
        failure_reasons.append(
            f"RGB contrast std {contrast_std:.2f} is below minimum {min_contrast_std:.2f}."
        )

    center_crop = _extract_center_crop(rgb_array)
    center_std = float(np.std(center_crop))
    center_range = float(np.max(center_crop) - np.min(center_crop))
    non_uniform_center = (
        center_std >= MIN_CENTER_STD and center_range >= MIN_CENTER_DYNAMIC_RANGE
    )
    if not non_uniform_center:
        failure_reasons.append(
            f"Center plot region is overly uniform (std={center_std:.2f}, "
            f"range={center_range:.2f})."
        )

    border_pixels = _extract_border_pixels(rgb_array, BORDER_STRIP_PX)
    border_median = np.median(border_pixels, axis=0)
    center_abs_diff = np.abs(center_crop - border_median)
    max_diff = float(np.max(center_abs_diff))
    mean_diff = float(np.mean(center_abs_diff))
    border_center_distinct = (
        max_diff >= MIN_BORDER_CENTER_MAX_DIFF
        and mean_diff >= MIN_BORDER_CENTER_MEAN_DIFF
    )
    if not border_center_distinct:
        failure_reasons.append(
            f"Center content is not visually distinct from canvas border "
            f"(max_diff={max_diff:.2f}, mean_diff={mean_diff:.2f})."
        )

    checks: dict[str, bool] = {
        "valid_png": True,
        "exact_dimensions": bool(exact_dimensions),
        "sufficient_contrast": bool(sufficient_contrast),
        "non_uniform_center": bool(non_uniform_center),
        "border_center_distinct": bool(border_center_distinct),
        "layout_ok": bool(effective_layout_ok),
    }
    passed = all(checks.values()) and len(failure_reasons) == 0

    return SanityCheckResult(
        passed=passed,
        width=int(actual_width),
        height=int(actual_height),
        contrast_std=contrast_std,
        checks=checks,
        failure_reasons=failure_reasons,
    )


def check_visual_margins(
    ws: TelemetryWorldState,
    min_crossing_delta: float = 3.0,
    min_threshold_margin: float = 2.0,
    min_peak_margin: float = 2.0,
) -> dict[str, object]:
    """Verify minimum vertical separation margins across all 3 telemetry task traps."""
    if ws.task_type == "curve_crossings":
        idx_a, idx_b = ws.target_indices
        deltas = [
            abs(val_a - val_b)
            for val_a, val_b in zip(ws.series[idx_a].values, ws.series[idx_b].values)
        ]
        min_margin = round(min(deltas), 6)
        required_margin = float(min_crossing_delta)
        passed = min_margin >= required_margin
        details: dict[str, object] = {
            "target_series": [ws.series[idx_a].name, ws.series[idx_b].name],
            "min_crossing_delta": min_margin,
        }
    elif ws.task_type == "threshold_breach":
        idx_a, idx_b = ws.target_indices
        min_alert = round(
            min(abs(val - ws.alert_threshold) for val in ws.series[idx_a].values),
            6,
        )
        min_floor = round(
            min(abs(val - ws.safe_floor) for val in ws.series[idx_b].values),
            6,
        )
        min_margin = min(min_alert, min_floor)
        required_margin = float(min_threshold_margin)
        passed = min_margin >= required_margin
        details = {
            "target_series": [ws.series[idx_a].name, ws.series[idx_b].name],
            "min_alert_margin": min_alert,
            "min_floor_margin": min_floor,
        }
    elif ws.task_type == "counterfactual_peak":
        peaks = sorted((max(spec.values) for spec in ws.series), reverse=True)
        top_peak = round(float(peaks[0]), 6)
        second_peak = round(float(peaks[1]), 6)
        min_margin = round(top_peak - second_peak, 6)
        required_margin = float(min_peak_margin)
        passed = min_margin >= required_margin
        details = {
            "top_peak": top_peak,
            "second_peak": second_peak,
        }
    else:
        raise ValueError(f"Unsupported task_type for visual margin check: {ws.task_type}")

    return {
        "passed": bool(passed),
        "task_type": ws.task_type,
        "min_margin": float(min_margin),
        "required_margin": float(required_margin),
        "details": details,
    }

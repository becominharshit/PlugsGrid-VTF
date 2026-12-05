"""Deterministic headless Matplotlib chart renderer for PulseGrid VTF."""

from dataclasses import dataclass
import hashlib
import io
from pathlib import Path

import matplotlib

matplotlib.use("Agg")

from matplotlib import font_manager
import matplotlib.pyplot as plt
from pydantic import BaseModel, ConfigDict, Field

from pulsegrid.core.schemas import (
    DifficultyTier,
    SeriesSpec,
    TaskType,
    TelemetryWorldState,
    ThemeMode,
)
from pulsegrid.render.sanity_verifier import (
    EXPECTED_IMAGE_SIZE,
    SanityCheckResult,
    verify_figure_layout,
    verify_png_sanity,
)

PNG_FIGSIZE: tuple[float, float] = (7.68, 5.12)
PNG_DPI: int = 100
PNG_METADATA: dict[str, str] = {"Software": "PulseGridVTF-1.0"}
DEFAULT_FONT_FAMILY: str = "DejaVu Sans"


@dataclass(frozen=True)
class _ThemePalette:
    """Immutable color tokens for clinical_light and icu_dark telemetry themes."""

    figure_bg: str
    axes_bg: str
    text_primary: str
    text_secondary: str
    grid_color: str
    spine_color: str
    legend_bg: str
    legend_edge: str
    marker_edge: str
    alert_line: str
    floor_line: str
    threshold_label_bg: str


_THEME_PALETTES: dict[ThemeMode, _ThemePalette] = {
    "clinical_light": _ThemePalette(
        figure_bg="#ffffff",
        axes_bg="#f8fafc",
        text_primary="#0f172a",
        text_secondary="#334155",
        grid_color="#cbd5e1",
        spine_color="#64748b",
        legend_bg="#ffffff",
        legend_edge="#cbd5e1",
        marker_edge="#ffffff",
        alert_line="#b91c1c",
        floor_line="#0369a1",
        threshold_label_bg="#ffffff",
    ),
    "icu_dark": _ThemePalette(
        figure_bg="#0b1120",
        axes_bg="#111827",
        text_primary="#f8fafc",
        text_secondary="#cbd5e1",
        grid_color="#334155",
        spine_color="#475569",
        legend_bg="#1e293b",
        legend_edge="#475569",
        marker_edge="#f8fafc",
        alert_line="#f87171",
        floor_line="#38bdf8",
        threshold_label_bg="#1e293b",
    ),
}

_TASK_TITLES: dict[TaskType, str] = {
    "curve_crossings": "PulseGrid Telemetry — Trajectory Crossing Monitor",
    "threshold_breach": "PulseGrid Telemetry — Dual-Threshold Monitor",
    "counterfactual_peak": "PulseGrid Telemetry — Peak Amplitude Monitor",
}


class RenderOutput(BaseModel):
    """Immutable rendered PNG artifact paired with SHA-256 digest and sanity result."""

    model_config = ConfigDict(strict=True, frozen=True)

    task_id: str = Field(min_length=1)
    png_bytes: bytes = Field(min_length=1)
    image_sha256: str = Field(pattern=r"^[0-9a-f]{64}$")
    sanity: SanityCheckResult


def _resolve_font_family() -> str:
    """Resolve optional bundled .ttf font in assets/fonts/ or fall back to DejaVu Sans."""
    resolved = Path(__file__).resolve()
    candidate_dirs: list[Path] = []
    if len(resolved.parents) > 3:
        candidate_dirs.append(resolved.parents[3] / "assets" / "fonts")
    candidate_dirs.append(Path.cwd() / "assets" / "fonts")

    for font_dir in candidate_dirs:
        if not font_dir.is_dir():
            continue
        ttf_files = sorted(font_dir.glob("*.ttf"))
        if not ttf_files:
            continue
        font_path = ttf_files[0]
        try:
            font_manager.fontManager.addfont(str(font_path))
            font_props = font_manager.FontProperties(fname=str(font_path))
            family_name = font_props.get_name()
            if family_name:
                return family_name
        except (OSError, ValueError, RuntimeError):
            return DEFAULT_FONT_FAMILY
    return DEFAULT_FONT_FAMILY


_PINNED_FONT_FAMILY: str = _resolve_font_family()
matplotlib.rcParams["font.family"] = _PINNED_FONT_FAMILY


def _build_rc_overrides() -> dict[str, object]:
    """Build deterministic Matplotlib rcParams overrides for cross-OS reproducibility."""
    return {
        "font.family": _PINNED_FONT_FAMILY,
        "figure.dpi": PNG_DPI,
        "savefig.dpi": PNG_DPI,
        "axes.unicode_minus": True,
        "path.simplify": False,
        "lines.antialiased": True,
        "text.antialiased": True,
    }


def _series_legend_label(spec: SeriesSpec, task_type: TaskType) -> str:
    """Format legend label, surfacing counterfactual semantic labels when required."""
    if task_type == "counterfactual_peak":
        return f"{spec.name} ({spec.semantic_label})"
    return spec.name


def _difficulty_plot_metrics(
    difficulty: DifficultyTier,
) -> tuple[float, float, float, float]:
    """Return (linewidth, markersize, xtick_fontsize, xtick_rotation) per difficulty."""
    if difficulty == "easy":
        return (2.4, 6.5, 9.5, 0.0)
    if difficulty == "medium":
        return (2.2, 5.8, 8.8, 0.0)
    return (1.9, 5.2, 8.0, 30.0)


def _compute_y_limits(ws: TelemetryWorldState) -> tuple[float, float]:
    """Compute padded y-axis bounds containing all series points and active thresholds."""
    all_values: list[float] = []
    for spec in ws.series:
        all_values.extend(spec.values)

    if ws.task_type == "threshold_breach":
        all_values.append(ws.alert_threshold)
        all_values.append(ws.safe_floor)

    data_min = min(all_values)
    data_max = max(all_values)
    span = data_max - data_min
    padding = max(6.0, span * 0.10)
    return (data_min - padding, data_max + padding)


def _compute_legend_columns(task_type: TaskType, series_count: int) -> int:
    """Select deterministic legend column count to prevent horizontal overflow."""
    if task_type == "counterfactual_peak":
        return min(series_count, 3)
    return min(series_count, 5)


def _compute_subplot_margins(
    ws: TelemetryWorldState,
    legend_ncol: int,
) -> tuple[float, float, float, float, float]:
    """Return (left, right, bottom, top, title_pad) tailored to task and legend rows."""
    legend_rows = (len(ws.series) + legend_ncol - 1) // legend_ncol
    left = 0.095
    right = 0.840 if ws.task_type == "threshold_breach" else 0.960
    bottom = 0.165 if ws.difficulty == "hard" else 0.135

    if legend_rows >= 3:
        top = 0.710
        title_pad = 72.0
    elif legend_rows == 2:
        top = 0.755
        title_pad = 54.0
    else:
        top = 0.805
        title_pad = 36.0

    return (left, right, bottom, top, title_pad)


def _format_threshold_value(value: float) -> str:
    """Format a threshold value cleanly without trailing noise."""
    if value.is_integer():
        return f"{value:.1f}"
    return f"{value:.2f}".rstrip("0").rstrip(".")


def render_world_state(ws: TelemetryWorldState) -> RenderOutput:
    """Deterministically render a TelemetryWorldState into a verified 768x512 PNG."""
    palette = _THEME_PALETTES[ws.theme]
    linewidth, markersize, xtick_fontsize, xtick_rotation = _difficulty_plot_metrics(
        ws.difficulty
    )
    legend_ncol = _compute_legend_columns(ws.task_type, len(ws.series))
    left, right, bottom, top, title_pad = _compute_subplot_margins(ws, legend_ncol)

    x_positions = list(range(len(ws.time_labels)))
    y_min, y_max = _compute_y_limits(ws)

    with matplotlib.rc_context(_build_rc_overrides()):
        fig = plt.figure(figsize=PNG_FIGSIZE, dpi=PNG_DPI, facecolor=palette.figure_bg)
        try:
            ax = fig.add_subplot(1, 1, 1)
            fig.subplots_adjust(left=left, right=right, bottom=bottom, top=top)

            ax.set_facecolor(palette.axes_bg)
            ax.grid(
                True,
                which="major",
                axis="both",
                linestyle=":",
                linewidth=0.8,
                color=palette.grid_color,
                alpha=0.85,
                zorder=1,
            )

            if ws.task_type == "threshold_breach":
                ax.axhline(
                    y=ws.alert_threshold,
                    color=palette.alert_line,
                    linestyle="--",
                    linewidth=1.8,
                    alpha=0.95,
                    zorder=2,
                )
                ax.axhline(
                    y=ws.safe_floor,
                    color=palette.floor_line,
                    linestyle="--",
                    linewidth=1.8,
                    alpha=0.95,
                    zorder=2,
                )

                alert_label = f"Alert: {_format_threshold_value(ws.alert_threshold)}"
                floor_label = f"Floor: {_format_threshold_value(ws.safe_floor)}"
                ax.text(
                    1.018,
                    ws.alert_threshold,
                    alert_label,
                    transform=ax.get_yaxis_transform(),
                    ha="left",
                    va="center",
                    fontsize=8.2,
                    fontweight="bold",
                    color=palette.alert_line,
                    clip_on=False,
                    bbox={
                        "boxstyle": "round,pad=0.22",
                        "facecolor": palette.threshold_label_bg,
                        "edgecolor": palette.alert_line,
                        "linewidth": 0.9,
                    },
                    zorder=6,
                )
                ax.text(
                    1.018,
                    ws.safe_floor,
                    floor_label,
                    transform=ax.get_yaxis_transform(),
                    ha="left",
                    va="center",
                    fontsize=8.2,
                    fontweight="bold",
                    color=palette.floor_line,
                    clip_on=False,
                    bbox={
                        "boxstyle": "round,pad=0.22",
                        "facecolor": palette.threshold_label_bg,
                        "edgecolor": palette.floor_line,
                        "linewidth": 0.9,
                    },
                    zorder=6,
                )

            for series_idx, spec in enumerate(ws.series):
                ax.plot(
                    x_positions,
                    spec.values,
                    label=_series_legend_label(spec, ws.task_type),
                    color=spec.color_hex,
                    linestyle=spec.linestyle,
                    linewidth=linewidth,
                    marker=spec.marker,
                    markersize=markersize,
                    markerfacecolor=spec.color_hex,
                    markeredgecolor=palette.marker_edge,
                    markeredgewidth=0.85,
                    zorder=3.0 + (series_idx * 0.1),
                )

            ax.set_xlim(-0.35, float(len(ws.time_labels) - 1) + 0.35)
            ax.set_ylim(y_min, y_max)
            ax.set_xticks(x_positions)
            ax.set_xticklabels(
                ws.time_labels,
                fontsize=xtick_fontsize,
                rotation=xtick_rotation,
                ha="right" if xtick_rotation > 0.0 else "center",
                color=palette.text_secondary,
            )

            ax.tick_params(
                axis="x",
                colors=palette.text_secondary,
                labelsize=xtick_fontsize,
                length=4.0,
            )
            ax.tick_params(
                axis="y",
                colors=palette.text_secondary,
                labelsize=9.0,
                length=4.0,
            )

            for spine_name in ("top", "right", "bottom", "left"):
                spine = ax.spines[spine_name]
                if spine_name in ("top", "right"):
                    spine.set_visible(False)
                else:
                    spine.set_color(palette.spine_color)
                    spine.set_linewidth(1.0)

            ax.set_xlabel(
                "Recorded Timestamp",
                fontsize=9.5,
                fontweight="medium",
                color=palette.text_primary,
                labelpad=6.0,
            )
            ax.set_ylabel(
                "Sensor Reading (units)",
                fontsize=9.5,
                fontweight="medium",
                color=palette.text_primary,
                labelpad=8.0,
            )
            ax.set_title(
                _TASK_TITLES[ws.task_type],
                fontsize=12.0,
                fontweight="bold",
                color=palette.text_primary,
                pad=title_pad,
                loc="center",
            )

            is_counterfactual = ws.task_type == "counterfactual_peak"
            legend_fontsize = 7.8 if is_counterfactual else 8.6
            legend_handlelength = 1.9 if is_counterfactual else 2.2
            legend_columnspacing = 0.9 if is_counterfactual else 1.1
            legend = ax.legend(
                loc="lower center",
                bbox_to_anchor=(0.5, 1.02),
                ncol=legend_ncol,
                frameon=True,
                facecolor=palette.legend_bg,
                edgecolor=palette.legend_edge,
                framealpha=0.95,
                fontsize=legend_fontsize,
                handlelength=legend_handlelength,
                columnspacing=legend_columnspacing,
                borderpad=0.45,
            )
            for legend_text in legend.get_texts():
                legend_text.set_color(palette.text_primary)

            layout_ok, layout_errors = verify_figure_layout(fig, ax)

            buffer = io.BytesIO()
            fig.savefig(
                buffer,
                format="png",
                dpi=PNG_DPI,
                facecolor=palette.figure_bg,
                edgecolor="none",
                metadata=PNG_METADATA,
            )
            png_bytes = buffer.getvalue()
        finally:
            plt.close(fig)

    image_sha256 = hashlib.sha256(png_bytes).hexdigest()
    sanity = verify_png_sanity(
        png_bytes=png_bytes,
        expected_size=EXPECTED_IMAGE_SIZE,
        layout_ok=layout_ok,
        layout_errors=layout_errors,
    )

    return RenderOutput(
        task_id=ws.task_id,
        png_bytes=png_bytes,
        image_sha256=image_sha256,
        sanity=sanity,
    )

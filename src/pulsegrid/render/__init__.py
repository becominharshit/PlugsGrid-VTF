"""Deterministic chart rendering, visual sanity verification, and bundle export."""

from pulsegrid.render.bundle import export_verified_bundle
from pulsegrid.render.chart_renderer import RenderOutput, render_world_state
from pulsegrid.render.sanity_verifier import (
    SanityCheckResult,
    check_visual_margins,
    verify_figure_layout,
    verify_png_sanity,
)

__all__ = [
    "RenderOutput",
    "SanityCheckResult",
    "check_visual_margins",
    "export_verified_bundle",
    "render_world_state",
    "verify_figure_layout",
    "verify_png_sanity",
]

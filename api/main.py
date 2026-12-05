"""Thin FastAPI backend for live deterministic PulseGrid VTF task generation."""

import base64
import json
import os
from pathlib import Path

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, ConfigDict, Field

from pulsegrid.core.generator import build_task_record, generate_world_state
from pulsegrid.core.schemas import DifficultyTier, TaskType, ThemeMode
from pulsegrid.render.chart_renderer import render_world_state

REPO_ROOT: Path = Path(__file__).resolve().parents[1]
REPORT_CANDIDATE_PATHS: tuple[Path, ...] = (
    REPO_ROOT / "artifacts" / "report.json",
    REPO_ROOT / "web" / "public" / "data" / "report.json",
)

app = FastAPI(
    title="PulseGrid VTF API",
    description="Deterministic Visual Task Factory live generation and report service.",
    version="0.1.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)


class GenerateTaskRequest(BaseModel):
    """Strict Pydantic v2 request payload for live deterministic task synthesis."""

    model_config = ConfigDict(strict=True, frozen=True)

    seed: int = Field(default=2026, ge=0, le=2_147_483_647)
    difficulty: DifficultyTier = "medium"
    task_type: TaskType = "curve_crossings"
    theme: ThemeMode = "clinical_light"


@app.get("/health")
def health_check() -> dict[str, str]:
    """Liveness probe for Render Free Tier health checks."""
    return {"status": "ok", "service": "pulsegrid-vtf"}


@app.get("/api/report")
def get_benchmark_report() -> dict[str, object]:
    """Serve the latest precomputed benchmark report JSON."""
    for candidate in REPORT_CANDIDATE_PATHS:
        if candidate.is_file():
            return json.loads(candidate.read_text(encoding="utf-8"))
    raise HTTPException(
        status_code=404,
        detail="Benchmark report not found at artifacts/report.json.",
    )


@app.post("/api/generate")
def generate_live_task(request: GenerateTaskRequest) -> dict[str, object]:
    """Deterministically generate, solve, render, and sanity-verify a telemetry task."""
    world_state = generate_world_state(
        seed=request.seed,
        difficulty=request.difficulty,
        theme=request.theme,
        task_type=request.task_type,
    )
    task_record = build_task_record(world_state)
    render_output = render_world_state(world_state)

    png_base64 = base64.b64encode(render_output.png_bytes).decode("ascii")
    return {
        "task_id": world_state.task_id,
        "png_base64": png_base64,
        "image_data_url": f"data:image/png;base64,{png_base64}",
        "image_sha256": render_output.image_sha256,
        "world_state_sha256": task_record.world_state_sha256,
        "question": task_record.question,
        "allowed_choices": task_record.allowed_choices,
        "ground_truth": task_record.ground_truth.model_dump(mode="json"),
        "sanity": render_output.sanity.model_dump(mode="json"),
        "world_state": world_state.model_dump(mode="json"),
    }


if __name__ == "__main__":
    import uvicorn

    port = int(os.environ.get("PORT", "8000"))
    uvicorn.run("api.main:app", host="0.0.0.0", port=port)

"""Security-hardened FastAPI backend for live deterministic PulseGrid VTF generation."""

import base64
from collections import deque
import json
import math
import os
from pathlib import Path
from threading import Lock
import time
from typing import Awaitable, Callable

from fastapi import FastAPI, HTTPException, Request, Response
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from pydantic import BaseModel, ConfigDict, Field

from pulsegrid.core.generator import build_task_record, generate_world_state
from pulsegrid.core.schemas import DifficultyTier, TaskType, ThemeMode
from pulsegrid.render.chart_renderer import render_world_state

REPO_ROOT: Path = Path(__file__).resolve().parents[1]
REPORT_CANDIDATE_PATHS: tuple[Path, ...] = (
    REPO_ROOT / "artifacts" / "report.json",
    REPO_ROOT / "web" / "public" / "data" / "report.json",
)

DEFAULT_ALLOWED_ORIGIN: str = "http://localhost:3000"
GENERATE_RATE_LIMIT_MAX_REQUESTS: int = 30
GENERATE_RATE_LIMIT_WINDOW_SECONDS: float = 60.0


def parse_allowed_origins(raw_origins: str | None) -> list[str]:
    """Parse comma-separated CORS origins, defaulting safely to localhost:3000."""
    if not raw_origins:
        return [DEFAULT_ALLOWED_ORIGIN]
    parsed: list[str] = []
    for entry in raw_origins.split(","):
        cleaned = entry.strip().rstrip("/")
        if cleaned and cleaned != "*" and cleaned not in parsed:
            parsed.append(cleaned)
    return parsed if parsed else [DEFAULT_ALLOWED_ORIGIN]


class SlidingWindowRateLimiter:
    """Thread-safe in-memory per-IP sliding window rate limiter for Render Free Tier."""

    def __init__(
        self,
        max_requests: int = GENERATE_RATE_LIMIT_MAX_REQUESTS,
        window_seconds: float = GENERATE_RATE_LIMIT_WINDOW_SECONDS,
        max_tracked_ips: int = 4096,
    ) -> None:
        self._max_requests = max_requests
        self._window_seconds = window_seconds
        self._max_tracked_ips = max_tracked_ips
        self._buckets: dict[str, deque[float]] = {}
        self._lock = Lock()

    def _evict_stale_buckets(self, cutoff: float) -> None:
        stale_keys = [
            ip
            for ip, timestamps in self._buckets.items()
            if not timestamps or timestamps[-1] <= cutoff
        ]
        for key in stale_keys:
            del self._buckets[key]

    def check_and_record(
        self,
        client_ip: str,
        now: float | None = None,
    ) -> tuple[bool, int]:
        """Return (allowed, retry_after_seconds) and record the request if allowed."""
        current = time.monotonic() if now is None else now
        cutoff = current - self._window_seconds

        with self._lock:
            if len(self._buckets) >= self._max_tracked_ips:
                self._evict_stale_buckets(cutoff)

            bucket = self._buckets.get(client_ip)
            if bucket is None:
                bucket = deque()
                self._buckets[client_ip] = bucket

            while bucket and bucket[0] <= cutoff:
                bucket.popleft()

            if len(bucket) >= self._max_requests:
                oldest = bucket[0]
                retry_after = max(1, math.ceil((oldest + self._window_seconds) - current))
                return False, retry_after

            bucket.append(current)
            return True, 0


def extract_client_ip(request: Request) -> str:
    """Resolve the originating client IP behind Render's reverse proxy or locally."""
    forwarded_for = request.headers.get("x-forwarded-for", "")
    if forwarded_for:
        first_hop = forwarded_for.split(",")[0].strip()
        if first_hop:
            return first_hop

    real_ip = request.headers.get("x-real-ip", "").strip()
    if real_ip:
        return real_ip

    if request.client and request.client.host:
        return request.client.host
    return "unknown"


ALLOWED_ORIGINS: list[str] = parse_allowed_origins(os.environ.get("ALLOWED_ORIGINS"))
_RENDER_LOCK = Lock()
generate_rate_limiter = SlidingWindowRateLimiter(
    max_requests=GENERATE_RATE_LIMIT_MAX_REQUESTS,
    window_seconds=GENERATE_RATE_LIMIT_WINDOW_SECONDS,
)
_RENDER_LOCK = Lock()

app = FastAPI(
    title="PulseGrid VTF API",
    description="Deterministic Visual Task Factory live generation and report service.",
    version="0.2.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=ALLOWED_ORIGINS,
    allow_credentials=False,
    allow_methods=["GET", "POST", "OPTIONS"],
    allow_headers=["Content-Type", "Authorization"],
)


@app.middleware("http")
async def apply_security_headers(
    request: Request,
    call_next: Callable[[Request], Awaitable[Response]],
) -> Response:
    """Attach baseline HTTP security headers to every API response."""
    response = await call_next(request)
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "DENY"
    response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
    return response


class GenerateTaskRequest(BaseModel):
    """Strict Pydantic v2 request payload for live deterministic task synthesis."""

    model_config = ConfigDict(strict=True, frozen=True)

    seed: int = Field(default=2026, ge=0, le=999_999_999)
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


@app.post("/api/generate", response_model=None)
def generate_live_task(
    payload: GenerateTaskRequest,
    http_request: Request,
) -> dict[str, object] | JSONResponse:
    """Deterministically generate, solve, render, and sanity-verify a telemetry task."""
    client_ip = extract_client_ip(http_request)
    allowed, retry_after = generate_rate_limiter.check_and_record(client_ip)
    if not allowed:
        return JSONResponse(
            status_code=429,
            content={
                "detail": (
                    "Rate limit exceeded: maximum 30 requests per minute on "
                    "POST /api/generate."
                ),
                "retry_after_seconds": retry_after,
            },
            headers={"Retry-After": str(retry_after)},
        )

    world_state = generate_world_state(
        seed=payload.seed,
        difficulty=payload.difficulty,
        theme=payload.theme,
        task_type=payload.task_type,
    )
    task_record = build_task_record(world_state)
    with _RENDER_LOCK:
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

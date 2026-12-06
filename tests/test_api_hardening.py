"""Security, validation, rate-limiting, and endpoint tests for api/main.py."""

from pathlib import Path
import sys

from pydantic import ValidationError
import pytest

REPO_ROOT = Path(__file__).resolve().parents[1]
if str(REPO_ROOT) not in sys.path:
    sys.path.insert(0, str(REPO_ROOT))

import api.main as api_main


def test_parse_allowed_origins_handles_defaults_and_wildcards() -> None:
    """CORS origin parser defaults safely to localhost:3000 and strips wildcards/slashes."""
    assert api_main.parse_allowed_origins(None) == ["http://localhost:3000"]
    assert api_main.parse_allowed_origins("*, , /") == ["http://localhost:3000"]
    assert api_main.parse_allowed_origins(
        "https://pulsegrid.vercel.app/, http://localhost:3000, *, https://pulsegrid.vercel.app"
    ) == ["https://pulsegrid.vercel.app", "http://localhost:3000"]


def test_sliding_window_rate_limiter_enforces_and_resets() -> None:
    """Rate limiter allows up to max_requests per window, blocks overflow, and resets."""
    limiter = api_main.SlidingWindowRateLimiter(max_requests=2, window_seconds=60.0)
    assert limiter.check_and_record("10.0.0.1", now=100.0) == (True, 0)
    assert limiter.check_and_record("10.0.0.1", now=105.0) == (True, 0)
    allowed, retry_after = limiter.check_and_record("10.0.0.1", now=110.0)
    assert allowed is False
    assert retry_after == 50

    # Different IP is independent
    assert limiter.check_and_record("10.0.0.2", now=110.0) == (True, 0)

    # First slot expires after 60s window
    assert limiter.check_and_record("10.0.0.1", now=161.0) == (True, 0)


def test_generate_task_request_strict_validation() -> None:
    """GenerateTaskRequest enforces seed bounds and strict integer typing."""
    valid = api_main.GenerateTaskRequest(
        seed=2026,
        difficulty="hard",
        task_type="counterfactual_peak",
        theme="icu_dark",
    )
    assert valid.seed == 2026

    with pytest.raises(ValidationError):
        api_main.GenerateTaskRequest(seed=-1)

    with pytest.raises(ValidationError):
        api_main.GenerateTaskRequest(seed="2026")  # type: ignore[arg-type]


def test_health_and_report_handlers() -> None:
    """Direct FastAPI handler smoke tests verify health and report fallback."""
    assert api_main.health_check() == {"status": "ok", "service": "pulsegrid-vtf"}
    report = api_main.get_benchmark_report()
    assert isinstance(report, dict)
    assert "models" in report

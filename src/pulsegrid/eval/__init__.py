"""Free-tier multi-VLM evaluation harness, caching, blind audit, and statistics."""

from pulsegrid.eval.blind_audit import run_blind_audit
from pulsegrid.eval.cache import EvalCache
from pulsegrid.eval.harness import (
    DEFAULT_SYSTEM_PROMPT,
    build_prompt_hash,
    call_vlm_single,
    run_evaluation,
)
from pulsegrid.eval.stats import (
    compute_paired_mcnemar,
    compute_wilson_ci,
    generate_benchmark_report,
)

__all__ = [
    "DEFAULT_SYSTEM_PROMPT",
    "EvalCache",
    "build_prompt_hash",
    "call_vlm_single",
    "compute_paired_mcnemar",
    "compute_wilson_ci",
    "generate_benchmark_report",
    "run_blind_audit",
    "run_evaluation",
]

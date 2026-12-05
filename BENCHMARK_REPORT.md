# PulseGrid VTF — Benchmark & Verification Report

- **Generated (UTC):** `2026-12-05T17:00:00Z`
- **Dataset:** `artifacts/dataset` (`180/180` tasks passed, `0` rejected, base seed `2026`)
- **Validation Suite:** `39/39` pytest tests passed (`92%` coverage on `pulsegrid.core`)
- **AST Mutation Audit:** `50/56` mutants killed (`89.29%`)

---

## 1. Executive Summary

Both evaluated Gemini Flash-Lite models completed all `180` stratified telemetry tasks with **`0.00%` format parse errors**, outperforming the text-only blind baseline (`11.67%`) and passing the `<= 30%` shortcut gate:

- **`gemini/gemini-3.1-flash-lite`** achieved **`33.33%`** overall accuracy (`60/180`, 95% Wilson CI `[26.86%, 40.50%]`, `+21.66%` vision lift, `70.37%` costume-twin consistency).
- **`gemini/gemini-3.5-flash-lite`** achieved **`22.78%`** overall accuracy (`41/180`, 95% Wilson CI `[17.26%, 29.44%]`, `+11.11%` vision lift, `66.67%` costume-twin consistency).
- **McNemar's Paired Test:** `gemini/gemini-3.1-flash-lite` outperformed `gemini/gemini-3.5-flash-lite` by **`+10.55%`** (`p = 0.009399 < 0.05`, statistically significant; `34` vs `15` discordant pairs).

---

## 2. Blind Shortcut Audit (`limit=60`, no images)

| Metric | Value |
| --- | --- |
| **Model** | `gemini/gemini-3.5-flash-lite` |
| **Evaluated / Correct** | `60` / `7` (`11.67%`) |
| **Parse Error Rate** | `0.00%` |
| **Shortcut Gate (`<= 30%`)** | **PASS** |
| **Blind `curve_crossings`** | `28.57%` |
| **Blind `threshold_breach`** | `5.56%` |
| **Blind `counterfactual_peak`** | `0.00%` |

---

## 3. Model Leaderboard (`180` Tasks)

| Model | Overall Acc (95% Wilson CI) | Vision Lift | Costume-Twin Consistency (95% CI) | Parse Errors | Avg Latency |
| --- | --- | ---: | --- | ---: | ---: |
| `gemini/gemini-3.1-flash-lite` | **33.33%** `[26.86%, 40.50%]` | `+21.66%` | **70.37%** (`57/81`, `[59.69%, 79.21%]`) | `0` (`0.00%`) | `3134.63 ms` |
| `gemini/gemini-3.5-flash-lite` | **22.78%** `[17.26%, 29.44%]` | `+11.11%` | **66.67%** (`54/81`, `[55.85%, 75.97%]`) | `0` (`0.00%`) | `2552.12 ms` |

### Breakdown by Task Type (`60` tasks each)

| Model | `curve_crossings` | `threshold_breach` | `counterfactual_peak` |
| --- | --- | --- | --- |
| `gemini/gemini-3.1-flash-lite` | **58.33%** (`35/60`, `[45.73%, 69.94%]`) | **41.67%** (`25/60`, `[30.06%, 54.27%]`) | **0.00%** (`0/60`, `[0.00%, 6.02%]`)* |
| `gemini/gemini-3.5-flash-lite` | **41.67%** (`25/60`, `[30.06%, 54.27%]`) | **26.67%** (`16/60`, `[17.13%, 39.01%]`) | **0.00%** (`0/60`, `[0.00%, 6.02%]`)* |

### Breakdown by Difficulty (`60` tasks each)

| Model | `easy` | `medium` | `hard` |
| --- | --- | --- | --- |
| `gemini/gemini-3.1-flash-lite` | **40.00%** (`24/60`) | **40.00%** (`24/60`) | **20.00%** (`12/60`) |
| `gemini/gemini-3.5-flash-lite` | **31.67%** (`19/60`) | **25.00%** (`15/60`) | **11.67%** (`7/60`) |

### Failure Taxonomy (`180` tasks per model)

| Category | `gemini/gemini-3.1-flash-lite` | `gemini/gemini-3.5-flash-lite` |
| --- | ---: | ---: |
| `CORRECT` | `60` | `41` |
| `OFF_BY_ONE_PERCEPTION` | `39` | `51` |
| `VALUE_EXTRACTION_ERROR` | `60` | `60` |
| `MULTI_HOP_LOGIC_ERROR` | `12` | `14` |
| `SPATIAL_CROSSING_ERROR` | `9` | `14` |
| `LANGUAGE_PRIOR_BIAS` | `0` | `0` |
| `FORMAT_PARSE_ERROR` | `0` | `0` |

> \* **Important Finding on `counterfactual_peak` (`0/60`):** Inspecting cached responses shows models frequently output the full legend label (e.g. `"Sensor-B (Critical-Alert)"`) instead of the bare sensor ID (`"Sensor-B"`). Because `pulsegrid/core/grader.py` currently requires an exact match against `Sensor-A`..`Sensor-E`, all `60` `counterfactual_peak` responses were classified as `VALUE_EXTRACTION_ERROR`, masking both true peak accuracy and `LANGUAGE_PRIOR_BIAS` counts.

---

## 4. Pairwise McNemar Test (`n = 180`)

- **Comparison:** `gemini/gemini-3.1-flash-lite` (A) vs `gemini/gemini-3.5-flash-lite` (B)
- **Both Correct:** `26` | **Both Wrong:** `105`
- **Only A Correct:** `34` | **Only B Correct:** `15` (`49` discordant pairs)
- **Accuracy Delta:** `+10.55%`
- **Exact p-value:** `0.009399` (`significant_at_0_05 = true`)

---

## 5. Quality & Mutation Audit Summary

| Target File | Total Mutants | Killed | Survived | Mutation Score |
| --- | ---: | ---: | ---: | ---: |
| `src/pulsegrid/core/solver.py` | `19` | `18` | `1` | **94.74%** |
| `src/pulsegrid/core/grader.py` | `37` | `32` | `5` | **86.49%** |
| **Total** | **`56`** | **`50`** | **`6`** | **`89.29%`** |

---

## 6. Harness Fixes & Provider Quota Notes

1. **Harness fixes (`src/pulsegrid/eval/harness.py`, `src/pulsegrid/eval/blind_audit.py`):**
   - Enabled `litellm.drop_params = True` and `drop_params=True` to avoid `UnsupportedParamsError` on Gemini 3.5+ models.
   - Set `max_tokens=2048` + `reasoning_effort="low"` for Gemini thinking models, and `max_tokens=256` for non-Gemini providers to stay within Groq TPM limits.
   - Added `timeout=60.0`, `LITELLM_LOCAL_MODEL_COST_MAP=True`, non-retryable client/daily-quota error filtering, `14.8s` Groq pacing, and flushed progress logging.
2. **Partial runs cached in `artifacts/eval_runs/eval_cache.sqlite` (free-tier daily quota caps):**
   - `groq/qwen/qwen3.8-27b`: `48/180` completed before hitting Groq's `200,000` TPD free-tier cap (Note: `meta-llama/llama-4-scout-17b-16e-instruct` returned `404 NotFoundError` on Groq).
   - `gemini/gemini-3.6-flash`: `19/180` completed before hitting Google AI Studio's `20` RPD free-tier cap.
   - `gemini/gemini-4-hydrogen`: `14/180` completed before hitting Google AI Studio's `20` RPD free-tier cap.
   - `gemini/gemini-3.8-flash`: unavailable during evaluation (`503 UNAVAILABLE` / read timeouts).

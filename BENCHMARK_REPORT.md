# PulseGrid VTF — Benchmark & Verification Report

- **Generated (UTC):** `2026-12-05T17:22:27.412878+00:00`
- **Dataset:** `artifacts/dataset` (`180/180` tasks passed, `0` rejected, base seed `2026`)
- **Validation Suite:** `41/41` pytest tests passed (`92%` coverage on `pulsegrid.core`)
- **AST Mutation Audit:** `50/56` mutants killed (`89.29%`)

---

## 1. Executive Summary

After updating `src/pulsegrid/core/grader.py` to normalize legend-suffixed sensor strings (such as `"Sensor-B (Critical-Alert)"` or `"Sensor-B: Critical-Alert"`) to canonical sensor IDs (`"Sensor-B"`), all cached `180`-task Gemini Flash-Lite evaluations were re-graded with `0` API calls and `0.00%` format parse errors:

- **`gemini/gemini-3.1-flash-lite`** achieved **`66.67%`** overall accuracy (`120/180`, 95% Wilson CI `[59.50%, 73.14%]`, **`+55.00%`** vision lift, `70.37%` costume-twin consistency), including **`100.00%` (`60/60`)** on `counterfactual_peak`.
- **`gemini/gemini-3.5-flash-lite`** achieved **`55.56%`** overall accuracy (`100/180`, 95% Wilson CI `[48.26%, 62.62%]`, **`+43.89%`** vision lift, `66.67%` costume-twin consistency), including **`98.33%` (`59/60`)** on `counterfactual_peak` with `1` `LANGUAGE_PRIOR_BIAS` error caught.
- **McNemar's Paired Test:** `gemini/gemini-3.1-flash-lite` outperformed `gemini/gemini-3.5-flash-lite` by **`+11.11%`** (`p = 0.0066 < 0.05`, statistically significant; `35` vs `15` discordant pairs).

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
| --- | --- | ---: | ---: | ---: | ---: |
| `gemini/gemini-3.1-flash-lite` | **66.67%** `[59.50%, 73.14%]` | `+55.00%` | **70.37%** (`57/81`, `[59.69%, 79.21%]`) | `0` (`0.00%`) | `3134.63 ms` |
| `gemini/gemini-3.5-flash-lite` | **55.56%** `[48.26%, 62.62%]` | `+43.89%` | **66.67%** (`54/81`, `[55.85%, 75.97%]`) | `0` (`0.00%`) | `2552.12 ms` |

### Breakdown by Task Type (`60` tasks each)

| Model | `curve_crossings` | `threshold_breach` | `counterfactual_peak` |
| --- | --- | --- | --- |
| `gemini/gemini-3.1-flash-lite` | **58.33%** (`35/60`, `[45.73%, 69.94%]`) | **41.67%** (`25/60`, `[30.06%, 54.27%]`) | **100.00%** (`60/60`, `[93.98%, 100.00%]`) |
| `gemini/gemini-3.5-flash-lite` | **41.67%** (`25/60`, `[30.06%, 54.27%]`) | **26.67%** (`16/60`, `[17.13%, 39.01%]`) | **98.33%** (`59/60`, `[91.14%, 99.71%]`) |

### Breakdown by Difficulty (`60` tasks each)

| Model | `easy` | `medium` | `hard` |
| --- | --- | --- | --- |
| `gemini/gemini-3.1-flash-lite` | **73.33%** (`44/60`, `[60.99%, 82.87%]`) | **73.33%** (`44/60`, `[60.99%, 82.87%]`) | **53.33%** (`32/60`, `[40.89%, 65.37%]`) |
| `gemini/gemini-3.5-flash-lite` | **65.00%** (`39/60`, `[52.36%, 75.83%]`) | **58.33%** (`35/60`, `[45.73%, 69.94%]`) | **43.33%** (`26/60`, `[31.57%, 55.90%]`) |

### Failure Taxonomy (`180` tasks per model)

| Category | `gemini/gemini-3.1-flash-lite` | `gemini/gemini-3.5-flash-lite` |
| --- | ---: | ---: |
| `CORRECT` | `120` | `100` |
| `OFF_BY_ONE_PERCEPTION` | `39` | `51` |
| `MULTI_HOP_LOGIC_ERROR` | `12` | `14` |
| `SPATIAL_CROSSING_ERROR` | `9` | `14` |
| `LANGUAGE_PRIOR_BIAS` | `0` | `1` |
| `VALUE_EXTRACTION_ERROR` | `0` | `0` |
| `FORMAT_PARSE_ERROR` | `0` | `0` |

---

## 4. Pairwise McNemar Test (`n = 180`)

- **Comparison:** `gemini/gemini-3.1-flash-lite` (A) vs `gemini/gemini-3.5-flash-lite` (B)
- **Both Correct:** `85` | **Both Wrong:** `45`
- **Only A Correct:** `35` | **Only B Correct:** `15` (`50` discordant pairs)
- **Accuracy Delta:** `+11.11%`
- **Exact p-value:** `0.0066` (`significant_at_0_05 = true`)

---

## 5. Quality & Mutation Audit Summary

| Target File | Total Mutants | Killed | Survived | Mutation Score |
| --- | ---: | ---: | ---: | ---: |
| `src/pulsegrid/core/solver.py` | `19` | `18` | `1` | **94.74%** |
| `src/pulsegrid/core/grader.py` | `37` | `32` | `5` | **86.49%** |
| **Total** | **`56`** | **`50`** | **`6`** | **`89.29%`** |

---

## 6. Grader Normalization & Harness Notes

1. **Legend-suffix normalization (`src/pulsegrid/core/grader.py`):**
   - Added `LEGEND_SUFFIX_PATTERN` in `_normalize_answer` so string outputs containing parenthetical or colon-delimited legend labels (e.g., `"Sensor-B (Critical-Alert)"` or `"Sensor-B: Critical-Alert"`) strip cleanly to the canonical sensor ID (`"Sensor-B"`) before matching `expected_answer` and evaluating `LANGUAGE_PRIOR_BIAS`.
   - Verified with two dedicated unit tests in `tests/test_core_boundaries.py`; `0` unnormalized `counterfactual_peak` strings remain across all `360` cached Gemini evaluation records.
2. **Harness fixes (`src/pulsegrid/eval/harness.py`, `src/pulsegrid/eval/blind_audit.py`):**
   - Enabled `litellm.drop_params = True` and `drop_params=True` to avoid `UnsupportedParamsError` on Gemini 3.5+ models.
   - Set `max_tokens=2048` + `reasoning_effort="low"` for Gemini thinking models, and `max_tokens=256` for non-Gemini providers to stay within Groq TPM limits.
   - Added `timeout=60.0`, `LITELLM_LOCAL_MODEL_COST_MAP=True`, non-retryable client/daily-quota error filtering, `14.8s` Groq pacing, and flushed progress logging.
3. **Partial runs cached in `artifacts/eval_runs/eval_cache.sqlite` (free-tier daily quota caps):**
   - `groq/qwen/qwen3.8-27b`: `48/180` completed before hitting Groq's `200,000` TPD free-tier cap (Note: `meta-llama/llama-4-scout-17b-16e-instruct` returned `404 NotFoundError` on Groq).
   - `gemini/gemini-3.6-flash`: `19/180` completed before hitting Google AI Studio's `20` RPD free-tier cap.
   - `gemini/gemini-4-hydrogen`: `14/180` completed before hitting Google AI Studio's `20` RPD free-tier cap.
   - `gemini/gemini-3.8-flash`: unavailable during evaluation (`503 UNAVAILABLE` / read timeouts).

# PulseGrid VTF — Grader Legend-Suffix Normalization Update

- **Date (UTC):** `2026-12-05`
- **Scope:** `src/pulsegrid/core/grader.py`, `tests/test_core_boundaries.py`, `BENCHMARK_REPORT.md`

---

## 1. Root Cause & Fix

Previously, `_normalize_answer` in `src/pulsegrid/core/grader.py` matched string answers against `allowed_choices` / series names using exact string equality only. When evaluated VLMs returned full legend labels such as `"Sensor-B (Critical-Alert)"` or `"Sensor-B: Critical-Alert"` on `counterfactual_peak` tasks, every response was misclassified as `VALUE_EXTRACTION_ERROR` (`0/60`), masking both true peak accuracy and `LANGUAGE_PRIOR_BIAS` detections.

### Changes Implemented
1. **`src/pulsegrid/core/grader.py`:**
   - Added `LEGEND_SUFFIX_PATTERN = re.compile(r"\s*(?:\([^)]*\)|:.*)\s*$")` after `FENCED_BLOCK_PATTERN`.
   - Updated `_normalize_answer` (`expected_type == "str"`) to strip parenthetical or colon-delimited legend suffixes (`candidate = LEGEND_SUFFIX_PATTERN.sub("", trimmed).strip()`) and match `candidate.lower() == name.lower()`, returning the canonical sensor ID (e.g., `"Sensor-B"`) before comparing against `expected_answer` and running `_is_language_prior_trap`.
2. **`tests/test_core_boundaries.py`:**
   - Added `test_grader_counterfactual_peak_legend_suffix_correct` covering `"Sensor-A (Nominal-Steady)"` and `"Sensor-A: Nominal-Steady"` → `CORRECT` (`parsed_answer == "Sensor-A"`).
   - Added `test_grader_counterfactual_peak_legend_suffix_language_prior_bias` covering `"Sensor-B (Critical-Alert)"` and `"Sensor-B: Critical-Alert"` → `LANGUAGE_PRIOR_BIAS` (`parsed_answer == "Sensor-B"`).

---

## 2. Verification Results

- **Pytest + Coverage:** `41/41` passed in `8.75s` (`92%` coverage on `pulsegrid.core`; `grader.py`: `96%`, `solver.py`: `98%`) — saved to `artifacts/validation/pytest_report.txt`.
- **AST Mutation Audit:** `50/56` mutants killed (`89.29%`), `6` survived (`solver.py`: `18/19` = `94.74%`; `grader.py`: `32/37` = `86.49%`) — saved to `artifacts/validation/mutation_report.md`.
- **Cache Integrity:** Re-ran `vtf blind-audit`, `vtf evaluate`, and `vtf report` with `100%` cache hits (`0` API calls) and verified `0` unnormalized `counterfactual_peak` strings remain across all `360` cached Gemini evaluation records.

---

## 3. Re-Graded Benchmark Impact (`180` Tasks, Seed `2026`)

| Metric | Before Fix | After Fix |
| --- | --- | --- |
| **`gemini/gemini-3.1-flash-lite` Overall Accuracy** | `33.33%` (`60/180`) | **`66.67%`** (`120/180`, 95% CI `[59.50%, 73.14%]`) |
| **`gemini/gemini-3.1-flash-lite` Vision Lift** | `+21.66%` | **`+55.00%`** |
| **`gemini/gemini-3.1-flash-lite` `counterfactual_peak`** | `0.00%` (`0/60`) | **`100.00%`** (`60/60`, 95% CI `[93.98%, 100.00%]`) |
| **`gemini/gemini-3.5-flash-lite` Overall Accuracy** | `22.78%` (`41/180`) | **`55.56%`** (`100/180`, 95% CI `[48.26%, 62.62%]`) |
| **`gemini/gemini-3.5-flash-lite` Vision Lift** | `+11.11%` | **`+43.89%`** |
| **`gemini/gemini-3.5-flash-lite` `counterfactual_peak`** | `0.00%` (`0/60`) | **`98.33%`** (`59/60`, `1` `LANGUAGE_PRIOR_BIAS`) |
| **Pairwise McNemar (`3.1` vs `3.5`)** | `+10.55%` (`p = 0.009399`) | **`+11.11%`** (`p = 0.0066`, `35` vs `15` discordant pairs) |
| **Blind Audit (`gemini/gemini-3.5-flash-lite`, `limit=60`)** | `7/60` (`11.67%`, PASS) | **`7/60`** (`11.67%`, `0` parse errors, **PASS**) |

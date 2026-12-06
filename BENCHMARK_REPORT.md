# PulseGrid VTF — Benchmark & Verification Report

- **Report Timestamp (UTC):** `2026-12-05T17:22:27.412878+00:00` | **Rigor Audit (UTC):** `2026-12-06T07:23:12.417190+00:00`
- **Dataset:** `artifacts/dataset` (`180/180` tasks passed post-render sanity checks, `0` rejected, base seed `2026`)
- **Domain Framing:** Synthetic ICU & remote patient-monitoring vital-sign trend charts rendered as normalized multi-channel sensor readings (`Sensor Reading (units)` vs. `Recorded Timestamp`), with dashed `Alert` and `Floor` threshold lines when applicable (without `bpm`/`SpO2` clinical units or shaded bands).
- **Test & Mutation Gates:** `44/44` pytest tests (`92%` coverage on `pulsegrid.core`) | `50/56` AST mutants killed (`89.29%`)

---

## 1. Key Headline Findings

1. **Sharp Task-Type Perception Cliff (`98–100%` Single-Point Peak vs. `27–58%` Spatial/Joint Logic):** Both evaluated Vision-Language Models achieve near-ceiling accuracy on `counterfactual_peak` (`100.00%` for `gemini/gemini-3.1-flash-lite`, `98.33%` for `gemini/gemini-3.5-flash-lite`), yet drop sharply on `curve_crossings` (`58.33%` and `41.67%`) and joint `threshold_breach` (`41.67%` and `26.67%`). On the strictly margin-clean subset (`158/180` tasks passing `check_visual_margins`), the gap remains pronounced: `threshold_breach` reaches only `50.00%` (`19/38`) for `gemini/gemini-3.1-flash-lite` and `34.21%` (`13/38`) for `gemini/gemini-3.5-flash-lite`.
2. **Density Cliff & Metamorphic Style Fragility:** Scaling chart density from Easy (`2` series × `6` timestamps) to Hard (`5` series × `14` timestamps) drops accuracy by `~20–22` percentage points (`73.33%` → `53.33%` on `gemini/gemini-3.1-flash-lite`; `65.00%` → `43.33%` on `gemini/gemini-3.5-flash-lite`). Across identical mathematical world states restyled between `clinical_light` and `icu_dark` (`81` matched pairs), model answers stay consistent only **`70.37%`** (`57/81`) and **`66.67%`** (`54/81`) of the time.
3. **Statistically Significant Model Separation (`p = 0.0066`) & Zero Parse Noise:** Paired McNemar evaluation over all `180` tasks shows `gemini/gemini-3.1-flash-lite` (`66.67%`, 95% CI `[59.50%, 73.14%]`) outperforms `gemini/gemini-3.5-flash-lite` (`55.56%`, 95% CI `[48.26%, 62.62%]`) by **`+11.11%`** (`p = 0.0066`, `35` vs. `15` discordant pairs), with **`0.00%` format parse errors** across all `360` visual and `60` blind evaluations.

---

## 2. Blind Text-Only Audit vs. Chance & Majority-Class Baselines

To verify visual grounding is required, `gemini/gemini-3.5-flash-lite` was evaluated with `image_path=None` across `60` stratified tasks and compared against theoretical uniform chance and the majority-class ("always guess the single most frequent ground-truth answer") baseline computed from the `180`-task ground-truth distribution (`artifacts/validation/rigor_audit.json`):

| Scope | Theoretical Random Chance | Majority-Class Baseline (180 tasks) | Blind Audit (`gemini/gemini-3.5-flash-lite`, `limit=60`) | Blind Parse Errors |
| --- | ---: | ---: | ---: | ---: |
| **Overall** | `18.58%` | `35.00%` (`63/180`) | **`11.67%`** (`7/60`, **PASS** `<= 30%` gate) | `0.00%` |
| `curve_crossings` | `11.27%` | `33.33%` (`20/60`, answer=`2`) | `28.57%` | `0.00%` |
| `threshold_breach` | `10.01%` | `21.67%` (`13/60`, answer=`2`) | `5.56%` | `0.00%` |
| `counterfactual_peak` | `34.44%` | `50.00%` (`30/60`, answer=`Sensor-A`) | `0.00%` | `0.00%` |

Overall blind text-only accuracy (`11.67%`, `0.00%` parse errors) falls **below both** theoretical random chance (`18.58%`) and majority-class guessing (`35.00%`), yielding `+55.00%` vision lift for `gemini/gemini-3.1-flash-lite` and `+43.89%` vision lift for `gemini/gemini-3.5-flash-lite`.

---

## 3. Model Leaderboard & Task Breakdown (`180` Tasks, Seed `2026`)

| Model | Overall Acc (95% Wilson CI) | Vision Lift | Costume-Twin Consistency (95% CI) | Parse Errors | Avg Latency |
| --- | --- | ---: | ---: | ---: | ---: |
| `gemini/gemini-3.1-flash-lite` | **66.67%** (`120/180`, `[59.50%, 73.14%]`) | `+55.00%` | **70.37%** (`57/81`, `[59.69%, 79.21%]`) | `0` (`0.00%`) | `3134.63 ms` |
| `gemini/gemini-3.5-flash-lite` | **55.56%** (`100/180`, `[48.26%, 62.62%]`) | `+43.89%` | **66.67%** (`54/81`, `[55.85%, 75.97%]`) | `0` (`0.00%`) | `2552.12 ms` |

### Accuracy by Task Type (`60` tasks per trap)

| Model | `counterfactual_peak` | `curve_crossings` | `threshold_breach` |
| --- | --- | --- | --- |
| `gemini/gemini-3.1-flash-lite` | **100.00%** (`60/60`, `[93.98%, 100.00%]`) | **58.33%** (`35/60`, `[45.73%, 69.94%]`) | **41.67%** (`25/60`, `[30.06%, 54.27%]`) |
| `gemini/gemini-3.5-flash-lite` | **98.33%** (`59/60`, `[91.14%, 99.71%]`) | **41.67%** (`25/60`, `[30.06%, 54.27%]`) | **26.67%** (`16/60`, `[17.13%, 39.01%]`) |

### Accuracy by Difficulty (`60` tasks per tier)

| Model | `easy` | `medium` | `hard` |
| --- | --- | --- | --- |
| `gemini/gemini-3.1-flash-lite` | **73.33%** (`44/60`, `[60.99%, 82.87%]`) | **73.33%** (`44/60`, `[60.99%, 82.87%]`) | **53.33%** (`32/60`, `[40.89%, 65.37%]`) |
| `gemini/gemini-3.5-flash-lite` | **65.00%** (`39/60`, `[52.36%, 75.83%]`) | **58.33%** (`35/60`, `[45.73%, 69.94%]`) | **43.33%** (`26/60`, `[31.57%, 55.90%]`) |

### Diagnostic Failure Taxonomy (`180` tasks per model)

| Failure Category | `gemini/gemini-3.1-flash-lite` | `gemini/gemini-3.5-flash-lite` |
| --- | ---: | ---: |
| `OFF_BY_ONE_PERCEPTION` | `39` (`21.67%`) | `51` (`28.33%`) |
| `MULTI_HOP_LOGIC_ERROR` | `12` (`6.67%`) | `14` (`7.78%`) |
| `SPATIAL_CROSSING_ERROR` | `9` (`5.00%`) | `14` (`7.78%`) |
| `LANGUAGE_PRIOR_BIAS` | `0` (`0.00%`) | `1` (`0.56%`) |
| `VALUE_EXTRACTION_ERROR` | `0` (`0.00%`) | `0` (`0.00%`) |
| `FORMAT_PARSE_ERROR` | `0` (`0.00%`) | `0` (`0.00%`) |
| `CORRECT` | `120` (`66.67%`) | `100` (`55.56%`) |

---

## 4. Pairwise McNemar Test (`n = 180`)

- **Model A:** `gemini/gemini-3.1-flash-lite` (`66.67%`) | **Model B:** `gemini/gemini-3.5-flash-lite` (`55.56%`)
- **Contingency:** Both Correct = `85` · Both Wrong = `45` · Only `gemini/gemini-3.1-flash-lite` Correct = `35` · Only `gemini/gemini-3.5-flash-lite` Correct = `15` (`50` discordant pairs)
- **Delta:** `+11.11%` | **Exact Two-Sided p-value:** `0.0066` (`significant_at_0_05 = true`)

---

## 5. Visual-Margin Rigor Audit (`artifacts/validation/rigor_audit.json`)

Using `check_visual_margins` (`min_crossing_delta = 3.0`, `min_threshold_margin = 2.0`, `min_peak_margin = 2.0` units):

| Subset | Tasks | `gemini/gemini-3.1-flash-lite` | `gemini/gemini-3.5-flash-lite` |
| --- | ---: | ---: | ---: |
| **Full Dataset** | `180` | `66.67%` (`120/180`) | `55.56%` (`100/180`) |
| **Margin-Clean Subset** | `158` (`87.78%`) | **`72.15%`** (`114/158`, `+5.48%`) | **`61.39%`** (`97/158`, `+5.83%`) |
| **Margin-Clean `threshold_breach`** | `38` (`63.33%` of `60`) | `50.00%` (`19/38`) | `34.21%` (`13/38`) |
| **Margin-Failed `threshold_breach`** | `22` (`1.6–1.9` units) | `27.27%` (`6/22`) | `13.64%` (`3/22`) |

`curve_crossings` (`60/60`, min margin `3.7` units) and `counterfactual_peak` (`60/60`, min margin `3.1` units) pass visual-margin checks 100%; all `22` margin warnings occur on `threshold_breach` medium (`3/20`) and hard (`19/20`) tasks where a point sits `1.6–1.9` units from a dashed line.

---

## 6. AST Mutation Audit & Surviving Mutants Analysis

`scripts/run_mutation_audit.py` executed `56` single-point AST mutations against `tests/test_core_boundaries.py`: **`50/56` killed (`89.29%`)** — `src/pulsegrid/core/solver.py`: `18/19` (`94.74%`), `src/pulsegrid/core/grader.py`: `32/37` (`86.49%`).

| Mutant ID | File & Line | Mutation | Source Context | Analysis |
| --- | --- | --- | --- | --- |
| `solver_M013` | `src/pulsegrid/core/solver.py:78` | `1` → `0` | `for spec in ws.series[1:]:` | **Equivalent mutant.** `best_value` is initialized from `ws.series[0]` and updated only on strict `series_max > best_value`, so re-checking `ws.series[0]` never changes the winner or tie-breaker. |
| `grader_M001` | `src/pulsegrid/core/grader.py:26` | `0` → `1` | `depth = 0` | In `_extract_balanced_json_objects`, `depth = 1` still succeeds on the boundary test's prose string because a stray leading `}` decrements `depth` back to `0` before the JSON object begins; no test starts prose with clean text and zero stray `}`. |
| `grader_M006` | `src/pulsegrid/core/grader.py:204` | `and` → `or` | `if task_type == "counterfactual_peak" and isinstance(parsed_answer, str):` | Earlier integer branches (`curve_crossings`, `threshold_breach`) already return on lines `186–202`, and `_normalize_answer` guarantees `parsed_answer` is `str` on `counterfactual_peak`, making both clauses co-extensive here. |
| `grader_M029` | `src/pulsegrid/core/grader.py:251` | `or` → `and` | `diagnostic_note=norm_error or "Parsed answer incompatible with task schema.",` | `_normalize_answer` always returns a non-empty `norm_error` when `normalized is None`, so `and` switches the note to the fallback string; boundary tests check `FailureCategory.FORMAT_PARSE_ERROR` without asserting exact fallback text. |
| `grader_M032` | `src/pulsegrid/core/grader.py:51` | `and` → `or` | `if depth == 0 and start_index is not None:` | Inside `if depth > 0:`, reaching `depth == 0` implies `start_index` was set on `{`; the `or` branch only diverges on nested JSON objects inside `VLMOutputSchema`, whose fields (`answer`, `brief_evidence`) are flat scalars. |
| `grader_M033` | `src/pulsegrid/core/grader.py:87` | `1` → `0` | `fenced_payload = match.group(1).strip()` | Using `match.group(0)` keeps markdown backticks so `model_validate_json` fails, and `_parse_vlm_output` falls through cleanly to `_extract_balanced_json_objects` which extracts the same JSON payload. |

---

## 7. Hack2skill Track 2 Rubric-to-Evidence Mapping

| Track 2 Criterion | Implementation & Artifact Evidence | Measured Result |
| --- | --- | --- |
| **Fresh Synthesis & Anti-Leakage** | Seed-isolated world-state generation (`pulsegrid/core/generator.py`), strict core import isolation (`test_core_package_strict_import_isolation`), blind text-only shortcut gate (`blind_audit.py`), and `rigor_audit.json` baseline comparison | `180/180` tasks verified fresh per seed; blind `gemini/gemini-3.5-flash-lite` = `11.67%` (`<= 30%` gate **PASS**, below `18.58%` random chance & `35.00%` majority class) |
| **Deterministic Solving & Verifier Integrity** | Pure mathematical solver (`pulsegrid/core/solver.py`), legend-suffix normalizing grader (`pulsegrid/core/grader.py`), Hypothesis property tests, and AST mutation audit (`scripts/run_mutation_audit.py`) | `44/44` pytest tests pass; `92%` core coverage; **`89.29%` (`50/56`)** AST mutation kill rate (`solver.py` `94.74%`, `grader.py` `86.49%`) |
| **Visual Sanity & Readability Rigor** | Headless Matplotlib Agg rendering with pinned DejaVu Sans, layout bounding-box verification (`verify_figure_layout`), PNG sanity checks (`verify_png_sanity`), `check_visual_margins`, and 20-task human spot-check | `180/180` bit-exact `768×512` PNGs (`0` clipping/contrast rejects); `158/180` (`87.78%`) pass strict all-3-trap margins; human spot-check (`seed=2026`) = **`17/20` (`85.00%`)** |
| **Diagnostic Evaluation & Statistical Rigor** | SQLite/JSONL-cached harness (`eval/harness.py`), 6-category failure taxonomy, 95% Wilson CIs, metamorphic `clinical_light` ↔ `icu_dark` costume twins, and exact McNemar test (`eval/stats.py`) | `0.00%` parse errors across `360` visual runs; `gemini/gemini-3.1-flash-lite` (`66.67%`) vs `gemini/gemini-3.5-flash-lite` (`55.56%`) significant at `p = 0.0066`; `66.67%–70.37%` twin consistency |
| **Reproducible Tooling & Interactive Studio** | `vtf` CLI (`generate`, `validate`, `blind-audit`, `evaluate`, `report`), FastAPI live seed API (`api/main.py`), Next.js True-Black Solar-Neon web studio (`web/`), and 1-click RLVR JSONL export | `GET /health` `200`, `POST /api/generate` verified (`sanity.passed == true`); static assets synced to `web/public/` with clean `next build` |

---

## 8. Explicit Limitations & Provider Notes

1. **Sub-cell Sample Size (`n = 20`):** Each `(task_type, difficulty)` sub-cell contains `20` tasks (`60` per trap, `60` per difficulty tier), so sub-cell percentages are descriptive rather than powered for fine-grained pairwise sub-cell hypothesis tests.
2. **₹0 Free-Tier Model Coverage:** Two Gemini Flash-Lite models (`gemini/gemini-3.1-flash-lite`, `gemini/gemini-3.5-flash-lite`) completed all `180` tasks (`360` visual + `60` blind calls). Three additional models hit free-tier daily caps during pilot runs (`groq/qwen/qwen3.8-27b`: `48/180` before Groq's `200,000` TPD limit; `gemini/gemini-3.6-flash`: `19/180` and `gemini/gemini-4-hydrogen`: `14/180` before Google AI Studio's `20` RPD limit; `gemini/gemini-3.8-flash`: `503 UNAVAILABLE` / timeouts; `groq/meta-llama/llama-4-scout-17b-16e-instruct`: `404 NotFoundError`). Partial responses remain cached in `artifacts/eval_runs/eval_cache.sqlite`.
3. **Single Normalized Chart Family:** Charts render normalized multi-channel sensor readings (`Sensor Reading (units)`) with dashed `Alert` / `Floor` thresholds on `threshold_breach`; they do not render clinical `bpm`/`SpO2` axis units or shaded normal-range bands.
4. **Threshold Margin Sensitivity (`22/60` `threshold_breach` Tasks):** As quantified in `artifacts/validation/rigor_audit.json`, `22` existing medium/hard `threshold_breach` tasks place a data point `1.6–1.9` units from a threshold line (`< 2.0` unit guard), though model accuracy stays low (`50.00%` and `34.21%`) even on the `38` margin-clean `threshold_breach` tasks.
5. **20-Task Human Spot-Check (`17/20` = `85.00%` Agreement):** Interactive visual review (`scripts/human_spot_check.py --seed 2026`, recorded in `artifacts/validation/human_spot_check.md`) yielded **`17/20` (`85.00%`)** human-vs-solver agreement — exceeding both evaluated models (`66.67%` and `55.56%`). Checking the 3 mismatches directly against `solver.py` confirms all 3 solver answers are mathematically exact (`pg_counterfactual_peak_easy_2045__costume`: `Sensor-A` max `90.1` vs `Sensor-B` `80.2`; `pg_threshold_breach_easy_2040`: `2` joint breaches at indices `[3, 5]`; `pg_threshold_breach_hard_2095__costume`: `3` joint breaches at indices `[0, 2, 4]`), reflecting human visual slip on the red decoy and threshold crossings rather than solver error.

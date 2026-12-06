# PulseGrid VTF — Deterministic Visual Task Factory for VLM Evaluation

**PulseGrid VTF** synthesizes ICU & remote patient-monitoring vital-sign trend charts (represented as normalized multi-channel sensor readings in units) fresh per integer seed, computes deterministic ground truth directly from the underlying `TelemetryWorldState`, validates rendered `768×512` PNGs and visual margins, and grades Vision-Language Models (VLMs) with zero LLM-as-a-judge circularity.

---

## Key Verified Findings (`180`-Task Suite, Seed `2026`)

1. **Task-Type Perception Cliff (`98–100%` Peak vs. `27–58%` Spatial/Joint Logic):** Both evaluated models reach near-ceiling accuracy on single-point `counterfactual_peak` (`100.00%` for `gemini/gemini-3.1-flash-lite`, `98.33%` for `gemini/gemini-3.5-flash-lite`), yet drop sharply on `curve_crossings` (`58.33%` / `41.67%`) and joint `threshold_breach` (`41.67%` / `26.67%`) — a gap that persists on the strictly margin-clean `158/180` subset (`threshold_breach`: `50.00%` / `34.21%`).
2. **Density Degradation & Theme Fragility:** Scaling from Easy (`2` series × `6` timestamps) to Hard (`5` series × `14` timestamps) drops accuracy by `~20–22` percentage points, while `clinical_light` ↔ `icu_dark` metamorphic twins flip answers ~`30–33%` of the time (`70.37%` and `66.67%` twin consistency).
3. **Significant Model Separation & Anti-Shortcut Grounding:** `gemini/gemini-3.1-flash-lite` (`66.67%`, 95% CI `[59.50%, 73.14%]`) outperforms `gemini/gemini-3.5-flash-lite` (`55.56%`, 95% CI `[48.26%, 62.62%]`) on paired McNemar (`p = 0.0066`), with `0.00%` format parse errors. Text-only blind auditing (`11.67%`, `0.00%` parse errors) scores below both theoretical uniform chance (`18.58%`) and majority-class guessing (`35.00%`).

---

## Hack2skill Track 2 Rubric-to-Evidence Mapping

| Criterion | Code & Artifacts | Measured Evidence |
| --- | --- | --- |
| **Fresh Synthesis & Anti-Leakage** | `src/pulsegrid/core/generator.py`, `src/pulsegrid/eval/blind_audit.py`, `scripts/audit_dataset_rigor.py` | `180/180` fresh-per-seed tasks; blind `gemini/gemini-3.5-flash-lite` = `11.67%` (`<= 30%` gate **PASS**, below `18.58%` chance & `35.00%` majority) |
| **Deterministic Solver & Grader Rigor** | `src/pulsegrid/core/solver.py`, `src/pulsegrid/core/grader.py`, `tests/test_core_boundaries.py`, `scripts/run_mutation_audit.py` | `44/44` pytest tests pass; `92%` core coverage; **`89.29%` (`50/56`)** AST mutation kill rate (`solver.py` `94.74%`, `grader.py` `86.49%`) |
| **Visual Sanity & Margin Guard** | `src/pulsegrid/render/chart_renderer.py`, `src/pulsegrid/render/sanity_verifier.py` (`verify_figure_layout`, `verify_png_sanity`, `check_visual_margins`), `scripts/human_spot_check.py` | `180/180` bit-exact `768×512` PNGs (`0` clipping/contrast rejects); `158/180` (`87.78%`) pass strict margins; human spot-check = **`17/20` (`85.00%`)** |
| **Statistical & Diagnostic Reporting** | `src/pulsegrid/eval/harness.py`, `src/pulsegrid/eval/stats.py`, `BENCHMARK_REPORT.md`, `artifacts/report.json` | 6-category taxonomy, 95% Wilson CIs, `70.37%` / `66.67%` costume-twin consistency, McNemar `p = 0.0066` |
| **Live Studio & RLVR Tooling** | `src/pulsegrid/cli.py`, `api/main.py`, `web/`, `scripts/sync_web_assets.py` | FastAPI `/health` + `/api/generate`, Next.js diagnostic dashboard, 1-click RLVR JSONL export |

---

## Quickstart (Local Development)

### 1. Python Backend, CLI & Validation
```bash
uv sync --extra dev
uv run pytest -v
uv run python scripts/run_mutation_audit.py
uv run python scripts/audit_dataset_rigor.py
uv run python scripts/sync_web_assets.py
```

Run the interactive 20-task human spot-check (writes `artifacts/validation/human_spot_check.md`):
```bash
uv run python scripts/human_spot_check.py
```

Generate a fresh dataset or re-evaluate cached runs via `vtf`:
```bash
uv run vtf generate --total 180 --seed 2026 --out artifacts/dataset
uv run vtf blind-audit --dataset artifacts/dataset --model mock/blind --limit 30 --cache artifacts/mock_runs
uv run vtf evaluate --dataset artifacts/dataset --models mock/frontier,mock/budget --cache artifacts/mock_runs
uv run vtf report --dataset artifacts/dataset --cache artifacts/mock_runs --out artifacts/mock_report.json
```

### 2. Live API & Next.js Studio
```bash
# Terminal 1 (FastAPI backend on :8000)
uv run uvicorn api.main:app --reload --port 8000

# Terminal 2 (Next.js studio on :3000)
cd web && npm install && npm run build && npm run dev
```

Copy `.env.example` to `.env` (and configure `web/.env.local` for optional Supabase Auth/Workspace features).

---

## Limitations

- **Sub-cell Sample Size:** `n = 20` per `(task_type, difficulty)` sub-cell is descriptive rather than powered for sub-cell hypothesis tests.
- **Model Scope on ₹0 Budget:** Two Gemini Flash-Lite models completed all `180` tasks (`360` visual + `60` blind calls); three additional models (`groq/qwen/qwen3.8-27b`, `gemini/gemini-3.6-flash`, `gemini/gemini-4-hydrogen`) hit free-tier daily quota caps during pilot runs.
- **Chart Representation:** Charts plot normalized multi-channel sensor units (`Sensor Reading (units)`) and dashed `Alert`/`Floor` threshold lines on `threshold_breach` — not clinical `bpm`/`SpO2` units or shaded bands.
- **Margin Audit Findings:** `22/60` medium/hard `threshold_breach` tasks sit `1.6–1.9` units from a dashed threshold (`< 2.0` unit guard), though model accuracy stays low (`50.00%` / `34.21%`) even on the `38` margin-clean `threshold_breach` tasks.

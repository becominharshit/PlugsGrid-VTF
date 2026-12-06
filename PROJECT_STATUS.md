# PulseGrid VTF — Project Status, Manual Checklist & Live Test Guide

- **Last Verified (UTC):** `2026-12-06T12:37:00Z`
- **Repository:** `https://github.com/becominharshit/PlugsGrid-VTF` (`main` @ `6b9632e`)
- **Overall Completion:** **`~95%` Ready (Code & Cloud Deployments Live; Manual Supabase Dashboard Setup Remaining)**

---

## 1. Readiness Scorecard

| Workstream | Completion | Status | Verified Evidence |
| --- | ---: | --- | --- |
| **Deterministic VTF Core & Chart Renderer** (`src/pulsegrid/core/`, `src/pulsegrid/render/`) | `100%` | Done & Verified | `48/48` pytest tests passing (including bit-exact render determinism, metamorphic/counterfactual twins, negative fault injection, visual margin guards, API hardening) |
| **Benchmark Dataset, Evals & Statistical Rigor** (`artifacts/`, `BENCHMARK_REPORT.md`) | `100%` | Done & Verified | `180/180` tasks passed sanity checks (`0` rejected); blind audit `11.67%` (`7/60`, PASS); `gemini/gemini-3.1-flash-lite` `66.67%` vs `gemini/gemini-3.5-flash-lite` `55.56%` (McNemar `p = 0.0066`); `50/56` AST mutants killed (`89.29%`); `158/180` (`87.78%`) visual-margin clean; `17/20` (`85.00%`) human spot-check |
| **FastAPI Backend & Render Deployment** (`api/main.py`, `render.yaml`) | `100%` | Live & Verified | `pulsegrid-vtf-api` (`srv-dcal9t68bjmc73ahtqig`) live at `https://pulsegrid-vtf-api.onrender.com`; `/health`, `/api/report`, CORS `OPTIONS`, and `/api/generate` all returned HTTP `200` |
| **Next.js Frontend & Vercel Deployment** (`web/`) | `100%` | Live & Verified | `web` (`prj_WaRKckRHhqTLo1NV7YVyNtJQQ1Mo`) deployed `READY` at `https://web-beta-sooty-31.vercel.app` (`dpl_5EuLmKVUcHpZCi7kALmgHxEM6qnt`); production public (`ssoProtection: preview`); `NEXT_PUBLIC_API_URL` verified embedded in `/studio` bundle; `13/13` static pages built |
| **Supabase Auth & RLS Persistence** (`supabase/schema.sql`, `/login`, `/workspace`) | `75%` | Manual Setup Needed | Vercel env vars synced for `paalusplohxmyhefgcrh`; you must confirm `supabase/schema.sql` and Supabase Auth Redirect URLs in the Supabase Dashboard |
| **Final Demo QA & Git Housekeeping** | `80%` | Ready for Walkthrough | Automated HTTP checks passed; your manual browser walkthrough + optional `git push` of this file remain |

---

## 2. Live Deployment Inventory

- **Frontend (Vercel):**
  - Primary URL: `https://web-beta-sooty-31.vercel.app` (also `https://web-conquerors3.vercel.app`)
  - Project / Team: `web` (`prj_WaRKckRHhqTLo1NV7YVyNtJQQ1Mo`) under `conquerors3` (`team_gHXxsxoyJd856f8PFAP9kcB0`)
  - Active Production Deploy: `dpl_5EuLmKVUcHpZCi7kALmgHxEM6qnt` (`READY`, commit `6b9632e`)
  - Deployment Protection: `ssoProtection.deploymentType = "preview"` (production is publicly accessible without a Vercel login)
- **Backend API (Render):**
  - Live URL: `https://pulsegrid-vtf-api.onrender.com`
  - Service / Deploy: `srv-dcal9t68bjmc73ahtqig` / `dep-dcal9te8bjmc73ahtr10` (`live`, commit `6b9632e`, free Python plan in `oregon`)
  - Dashboard: `https://dashboard.render.com/web/srv-dcal9t68bjmc73ahtqig`
  - CORS `ALLOWED_ORIGINS`: `https://web-beta-sooty-31.vercel.app,https://web-conquerors3.vercel.app,https://web-git-main-conquerors3.vercel.app,http://localhost:3000`
- **Database & Auth (Supabase):**
  - Project Ref / URL: `paalusplohxmyhefgcrh` (`https://paalusplohxmyhefgcrh.supabase.co`)
  - Vercel Env Vars Configured: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, and `NEXT_PUBLIC_API_URL`

---

## 3. What You Must Do Manually

### Required (Takes ~4 Minutes)

1. **Apply the Database Schema & RLS Policies in Supabase (if not already run):**
   - Open your Supabase project (`paalusplohxmyhefgcrh`) → **SQL Editor** → **New query**.
   - Paste the full contents of `supabase/schema.sql` and click **Run**.
   - What this sets up:
     - Creates table `public.saved_seeds` + index `idx_saved_seeds_user_created`
     - Enables Row-Level Security (`ALTER TABLE public.saved_seeds ENABLE ROW LEVEL SECURITY`)
     - Revokes anonymous access (`REVOKE ALL ON public.saved_seeds FROM anon`) and grants `SELECT, INSERT, DELETE` to `authenticated`
     - Creates policies `saved_seeds_select_own`, `saved_seeds_insert_own`, and `saved_seeds_delete_own` (`auth.uid() = user_id`)

2. **Configure Supabase Auth Redirect URLs:**
   - Open Supabase → **Authentication** → **URL Configuration**:
     - **Site URL:** `https://web-beta-sooty-31.vercel.app`
     - **Redirect URLs** (add all three):
       - `https://web-beta-sooty-31.vercel.app/workspace`
       - `https://web-conquerors3.vercel.app/workspace`
       - `http://localhost:3000/workspace`
   - **Demo Tip:** Under **Authentication → Providers → Email**, if you want judges or testers to sign up and jump straight into `/workspace` without waiting for a confirmation email, toggle off **Confirm email** (or test with an existing confirmed account).

### Optional (Depending on Your Demo Plan)

3. **Google OAuth Setup (Optional):**
   - `/login` includes a **Google** sign-in button that redirects to `${window.location.origin}/workspace`.
   - If you want Google Sign-In enabled, add your Google OAuth Client ID and Client Secret under **Supabase → Authentication → Providers → Google**. Email + Password authentication works independently without Google OAuth.

4. **Pre-Warm Render Free Tier Before Live Demos (Optional):**
   - Render's free tier spins down after ~15 minutes of idle time (cold start takes ~30–60 seconds).
   - Before presenting or sharing with judges, visit `https://pulsegrid-vtf-api.onrender.com/health` once so `/studio` responds immediately.

5. **Push This Status File to GitHub (Optional):**
   - `PROJECT_STATUS.md` is currently only in your local workspace; commit and push it if you want it tracked on GitHub.

---

## 4. How to Test Your Live Website (Step-by-Step)

Open an incognito/normal browser window without logging into Vercel to verify everything judges and users will experience.

### Part A — Public Pages & Static Benchmark Data

1. Open **`https://web-beta-sooty-31.vercel.app`** (`/`):
   - Verify the True-Black Solar-Neon hero, navigation bar, and headline metrics (`180` tasks, `66.67%` vs `55.56%`, `11.67%` blind audit, `89.29%` AST mutation score) render without layout glitches.
2. Open DevTools (`F12`) → **Console** and **Network**:
   - Confirm **0 uncaught console errors** and **`/data/report.json`** returns HTTP `200`.
3. Visit each public route and verify content loads cleanly:
   - **`/lab`** — Interactive charts, difficulty/task-type breakdowns, and failure taxonomy.
   - **`/gallery`** — Inspection gallery cards with chart PNG images loaded from `/images/`.
   - **`/validation`** — Mutation audit breakdown (`50/56` mutants killed), fault-injection summary, and rigor/spot-check evidence.
   - **`/privacy`** and **`/terms`** — Legal/privacy documentation rendering cleanly (`saved_seeds` RLS description).

### Part B — Live Seed Studio & Render Backend Integration (`/studio`)

1. Navigate to **`https://web-beta-sooty-31.vercel.app/studio`**.
2. Keep or pick parameters (for example `seed=2026`, `task_type=curve_crossings`, `difficulty=medium`, `theme=icu_dark`) and click **Generate** (or Synthesize):
   - In DevTools → **Network**, verify the `POST` goes to **`https://pulsegrid-vtf-api.onrender.com/api/generate`** (not `localhost:8000`) and returns HTTP `200` with no CORS errors.
   - Verify the rendered PNG chart appears, `sanity.passed` shows passed, and `image_sha256` displays (`1b57701a...` for `seed=2026`, `medium`, `curve_crossings`, `icu_dark`).
3. **Test Determinism:** Re-generate the exact same `(seed, task_type, difficulty, theme)` twice and verify `image_sha256` is identical. Change `seed` to `9999` and verify a new image & hash are synthesized.
4. **Test Human-vs-Solver Grading & RLVR Export:**
   - Submit an answer guess in the studio challenge panel and confirm deterministic grading matches the solver output.
   - Trigger the RLVR JSONL export and verify a valid `.jsonl` download is produced.

### Part C — Authentication, Saving & RLS Isolation (`/login` → `/studio` → `/workspace`)

*(Run after completing Section 3 Steps 1–2 in Supabase.)*

1. Navigate to **`https://web-beta-sooty-31.vercel.app/login`**:
   - Create an account with Email + Password (or sign in) and verify redirect to **`/workspace`**.
2. Return to **`/studio`**, generate a chart, and click **Save Seed** to store it in `public.saved_seeds`.
3. Navigate to **`/workspace`**:
   - Verify your saved seed appears in your list.
   - Click **Reopen in Studio** (confirm parameters reload in `/studio`).
   - Return to `/workspace`, delete a saved entry, refresh the page, and confirm deletion persisted.
4. **Optional Multi-User RLS Check:**
   - Sign in as a second test account in a separate Incognito window and confirm Account B sees `0` of Account A's `saved_seeds` rows.

### Part D — Direct Backend API Smoke Checks (PowerShell)

Run these commands locally anytime to test the Render backend directly:

```powershell
$base = "https://pulsegrid-vtf-api.onrender.com"

# 1. Health & precomputed report
Invoke-RestMethod -Uri "$base/health" -Method Get
Invoke-RestMethod -Uri "$base/api/report" -Method Get | Select-Object generated_at_utc, dataset_summary

# 2. CORS preflight for Vercel production origin
$opt = Invoke-WebRequest -UseBasicParsing -Uri "$base/api/generate" -Method Options -Headers @{
  Origin = "https://web-beta-sooty-31.vercel.app"
  "Access-Control-Request-Method" = "POST"
  "Access-Control-Request-Headers" = "Content-Type"
}
"$($opt.StatusCode) | Allow-Origin=$($opt.Headers['Access-Control-Allow-Origin'])"

# 3. Live deterministic task synthesis
$body = '{"seed":2026,"difficulty":"medium","task_type":"curve_crossings","theme":"icu_dark"}'
$res = Invoke-RestMethod -Uri "$base/api/generate" -Method Post -ContentType "application/json" -Body $body
$res | Select-Object task_id, image_sha256, world_state_sha256, sanity
```

---

## 5. Completed Verification Summary (`main` @ `6b9632e`)

- **Backend tests (`uv run pytest -v`):** `48 passed`
- **Frontend tests & typecheck:** `npx tsc --noEmit` (`0` errors), `src/lib/rlvr-export.test.ts` (`2/2` passed), `npm run build` (`13/13` static pages built)
- **Dataset & Evaluation integrity:** `180/180` cached dataset tasks untouched; `0` unauthorized VLM API calls
- **Production HTTP probes:**
  - `GET https://web-beta-sooty-31.vercel.app/` → `200`
  - `GET https://web-beta-sooty-31.vercel.app/studio` → `200` (`pulsegrid-vtf-api.onrender.com` verified inside `/_next/static/chunks/app/studio/page-953eb01d0cb0f1c4.js`)
  - `GET https://web-beta-sooty-31.vercel.app/lab` → `200`
  - `GET https://web-beta-sooty-31.vercel.app/data/report.json` → `200`
  - `GET https://pulsegrid-vtf-api.onrender.com/health` → `200`
  - `OPTIONS https://pulsegrid-vtf-api.onrender.com/api/generate` → `200` (`Access-Control-Allow-Origin: https://web-beta-sooty-31.vercel.app`)
  - `POST https://pulsegrid-vtf-api.onrender.com/api/generate` → `200` (`sanity.passed = True`)

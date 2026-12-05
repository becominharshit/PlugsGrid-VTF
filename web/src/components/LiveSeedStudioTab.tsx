"use client";

import { useEffect, useState } from "react";
import {
  AlertCircle,
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  Loader2,
  Play,
  Shuffle,
} from "lucide-react";
import type {
  DifficultyTier,
  GenerateResponsePayload,
  TaskType,
  ThemeMode,
} from "@/types/report";

const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL?.replace(/\/+$/, "") ||
  "http://localhost:8000";

const REQUEST_TIMEOUT_MS = 90_000;

export function LiveSeedStudioTab() {
  const [seed, setSeed] = useState<number>(2026);
  const [taskType, setTaskType] = useState<TaskType>("curve_crossings");
  const [difficulty, setDifficulty] = useState<DifficultyTier>("medium");
  const [theme, setTheme] = useState<ThemeMode>("clinical_light");

  const [loading, setLoading] = useState<boolean>(false);
  const [elapsedSec, setElapsedSec] = useState<number>(0);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<GenerateResponsePayload | null>(null);
  const [copiedSha, setCopiedSha] = useState<boolean>(false);
  const [showWorldJson, setShowWorldJson] = useState<boolean>(false);

  useEffect(() => {
    if (!loading) {
      setElapsedSec(0);
      return;
    }
    const timer = window.setInterval(() => {
      setElapsedSec((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [loading]);

  function handleRandomizeSeed() {
    const nextSeed = Math.floor(Math.random() * 90_000) + 1000;
    setSeed(nextSeed);
  }

  async function handleGenerate(event: React.FormEvent) {
    event.preventDefault();
    setLoading(true);
    setError(null);
    setCopiedSha(false);

    const controller = new AbortController();
    const timeoutId = window.setTimeout(
      () => controller.abort(),
      REQUEST_TIMEOUT_MS
    );

    try {
      const response = await fetch(`${API_BASE_URL}/api/generate`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          seed: Number.isFinite(seed) ? Math.max(0, Math.trunc(seed)) : 2026,
          difficulty,
          task_type: taskType,
          theme,
        }),
        signal: controller.signal,
      });

      if (!response.ok) {
        let detail = `Backend returned HTTP ${response.status}.`;
        try {
          const errBody = (await response.json()) as { detail?: string };
          if (errBody?.detail) {
            detail = String(errBody.detail);
          }
        } catch {
          // Ignore non-JSON error payloads
        }
        throw new Error(detail);
      }

      const payload = (await response.json()) as GenerateResponsePayload;
      setResult(payload);
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") {
        setError(
          "Request timed out after 90 seconds. The Render free-tier backend may still be waking from sleep—please retry."
        );
      } else {
        setError(
          err instanceof Error
            ? `${err.message} (Target: ${API_BASE_URL}/api/generate)`
            : `Unable to reach generator backend at ${API_BASE_URL}.`
        );
      }
    } finally {
      window.clearTimeout(timeoutId);
      setLoading(false);
    }
  }

  async function handleCopySha(sha: string) {
    try {
      await navigator.clipboard.writeText(sha);
      setCopiedSha(true);
      window.setTimeout(() => setCopiedSha(false), 1800);
    } catch {
      setCopiedSha(false);
    }
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-[360px_1fr] gap-6 items-start">
      {/* Interactive Generator Form */}
      <section className="bg-white border border-slate-200 rounded-xl p-6">
        <h2 className="text-base font-semibold text-slate-900">
          Live Deterministic Seed Studio
        </h2>
        <p className="text-xs text-slate-500 mt-1 leading-relaxed">
          Synthesize, mathematically solve, render (768×512 Agg PNG), and
          sanity-verify a fresh telemetry task from any integer seed.
        </p>

        <form onSubmit={handleGenerate} className="mt-5 space-y-5">
          <div>
            <label
              htmlFor="seed-input"
              className="block text-xs font-medium text-slate-700 mb-1.5"
            >
              Deterministic Seed
            </label>
            <div className="flex items-center gap-2">
              <input
                id="seed-input"
                type="number"
                min={0}
                max={2147483647}
                step={1}
                value={seed}
                onChange={(e) => setSeed(Number(e.target.value))}
                className="flex-1 h-10 px-3 text-sm font-mono tabular-nums bg-white border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-sky-600"
                required
              />
              <button
                type="button"
                onClick={handleRandomizeSeed}
                aria-label="Randomize seed"
                className="h-10 px-3 inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap"
              >
                <Shuffle className="w-3.5 h-3.5" />
                Random
              </button>
            </div>
          </div>

          <div>
            <label
              htmlFor="task-type-select"
              className="block text-xs font-medium text-slate-700 mb-1.5"
            >
              Task Type
            </label>
            <select
              id="task-type-select"
              value={taskType}
              onChange={(e) => setTaskType(e.target.value as TaskType)}
              className="w-full h-10 px-3 text-sm bg-white border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-sky-600"
            >
              <option value="curve_crossings">
                Curve Crossings (Spatial Tracking)
              </option>
              <option value="threshold_breach">
                Threshold Breach (Joint AND Logic)
              </option>
              <option value="counterfactual_peak">
                Counterfactual Peak (Anti-Prior Trap)
              </option>
            </select>
          </div>

          <div>
            <span className="block text-xs font-medium text-slate-700 mb-1.5">
              Difficulty Tier
            </span>
            <div className="grid grid-cols-3 gap-1.5 p-1 bg-slate-100 rounded-lg">
              {(["easy", "medium", "hard"] as const).map((tier) => (
                <button
                  key={tier}
                  type="button"
                  onClick={() => setDifficulty(tier)}
                  className={`py-2 text-xs font-semibold capitalize rounded-md transition-colors ${
                    difficulty === tier
                      ? "bg-white text-slate-900 shadow-sm"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  {tier}
                </button>
              ))}
            </div>
          </div>

          <div>
            <span className="block text-xs font-medium text-slate-700 mb-1.5">
              Chart Theme
            </span>
            <div className="grid grid-cols-2 gap-1.5 p-1 bg-slate-100 rounded-lg">
              <button
                type="button"
                onClick={() => setTheme("clinical_light")}
                className={`py-2 text-xs font-semibold rounded-md transition-colors ${
                  theme === "clinical_light"
                    ? "bg-white text-slate-900 shadow-sm"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                Clinical Light
              </button>
              <button
                type="button"
                onClick={() => setTheme("icu_dark")}
                className={`py-2 text-xs font-semibold rounded-md transition-colors ${
                  theme === "icu_dark"
                    ? "bg-white text-slate-900 shadow-sm"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                ICU Dark
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full h-11 px-4 inline-flex items-center justify-center gap-2 text-sm font-semibold text-white bg-[#0284C7] hover:bg-sky-700 disabled:opacity-60 rounded-lg transition-colors"
          >
            {loading ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                Generating ({elapsedSec}s)...
              </>
            ) : (
              <>
                <Play className="w-4 h-4" />
                Generate &amp; Verify Task
              </>
            )}
          </button>

          {loading && elapsedSec >= 4 && (
            <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg p-3 leading-relaxed">
              Waking up the Render free-tier FastAPI backend (cold starts can
              take 30–60s). Waiting up to 90s ({elapsedSec}s elapsed)...
            </p>
          )}

          <p className="text-[11px] font-mono text-slate-400 break-all">
            Endpoint: {API_BASE_URL}/api/generate
          </p>
        </form>
      </section>

      {/* Output Inspector Panel */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 min-h-[460px]">
        {error ? (
          <div className="bg-red-50 border border-red-200 rounded-lg p-4 flex items-start gap-3">
            <AlertCircle className="w-5 h-5 text-[#DC2626] shrink-0 mt-0.5" />
            <div className="space-y-1.5">
              <h3 className="text-sm font-semibold text-red-900">
                Live Generator Backend Unreachable
              </h3>
              <p className="text-xs text-red-800 leading-relaxed">{error}</p>
              <p className="text-xs text-slate-600">
                Benchmark Overview, Failure Gallery, and Validation &amp; Proof
                tabs remain 100% functional from static Vercel assets.
              </p>
            </div>
          </div>
        ) : !result ? (
          <div className="h-full min-h-[400px] flex flex-col items-center justify-center text-center px-4">
            <p className="text-sm font-semibold text-slate-900">
              Ready to synthesize a deterministic visual task
            </p>
            <p className="text-xs text-slate-500 mt-1.5 max-w-md leading-relaxed">
              Select a seed, task type, difficulty, and theme on the left, then
              click <span className="font-semibold">Generate &amp; Verify Task</span>{" "}
              to render a bit-exact 768×512 PNG alongside its cryptographic hash
              and exact mathematical ground truth.
            </p>
          </div>
        ) : (
          <div className="space-y-6">
            {/* Rendered Chart */}
            <div className="border border-slate-200 rounded-lg overflow-hidden bg-slate-50">
              <img
                src={result.image_data_url}
                alt={`Generated PulseGrid chart ${result.task_id}`}
                referrerPolicy="no-referrer"
                className="w-full h-auto block"
              />
            </div>

            {/* SHA-256 & Sanity Verifier Summary */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="bg-slate-50 border border-slate-200 rounded-lg p-4 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-700">
                    Image SHA-256
                  </span>
                  <button
                    type="button"
                    onClick={() => handleCopySha(result.image_sha256)}
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-[#0284C7] hover:text-sky-800"
                  >
                    {copiedSha ? (
                      <>
                        <Check className="w-3.5 h-3.5" />
                        Copied
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        Copy
                      </>
                    )}
                  </button>
                </div>
                <p className="text-xs font-mono text-slate-800 break-all">
                  {result.image_sha256}
                </p>
                <p className="text-[11px] font-mono text-slate-500">
                  Task ID: {result.task_id}
                </p>
              </div>

              <div className="bg-slate-50 border border-slate-200 rounded-lg p-4 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-700">
                    Post-Render Sanity Verifier
                  </span>
                  <span
                    className={`text-xs font-mono font-bold ${
                      result.sanity.passed
                        ? "text-emerald-700"
                        : "text-[#DC2626]"
                    }`}
                  >
                    {result.sanity.passed ? "PASSED" : "FAILED"}
                  </span>
                </div>
                <p className="text-xs font-mono tabular-nums text-slate-600">
                  {result.sanity.width}×{result.sanity.height} px · contrast σ ={" "}
                  {result.sanity.contrast_std.toFixed(2)}
                </p>
                <div className="flex flex-wrap gap-x-3 gap-y-1 pt-1">
                  {Object.entries(result.sanity.checks).map(([key, ok]) => (
                    <span
                      key={key}
                      className={`text-[11px] font-mono ${
                        ok ? "text-emerald-700" : "text-[#DC2626]"
                      }`}
                    >
                      {ok ? "✓" : "✗"} {key}
                    </span>
                  ))}
                </div>
              </div>
            </div>

            {/* Exact Mathematical Ground Truth */}
            <div className="bg-slate-50 border border-slate-200 rounded-lg p-4 space-y-3">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <span className="text-xs font-semibold text-slate-700">
                  Exact Mathematical Ground Truth
                </span>
                <span className="text-lg font-bold font-mono tabular-nums text-[#0284C7]">
                  {String(result.ground_truth.exact_answer)}{" "}
                  <span className="text-xs font-normal text-slate-500">
                    ({result.ground_truth.answer_type})
                  </span>
                </span>
              </div>
              <p className="text-sm text-slate-800 leading-relaxed">
                {result.question}
              </p>
              <pre className="text-[11px] font-mono text-slate-700 bg-white border border-slate-200 rounded-md p-3 overflow-x-auto">
                {JSON.stringify(result.ground_truth.intermediate_steps, null, 2)}
              </pre>
            </div>

            {/* Collapsible World-State JSON */}
            <div className="border-t border-slate-100 pt-4">
              <button
                type="button"
                onClick={() => setShowWorldJson((open) => !open)}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 hover:text-slate-900"
              >
                {showWorldJson ? (
                  <ChevronDown className="w-4 h-4" />
                ) : (
                  <ChevronRight className="w-4 h-4" />
                )}
                {showWorldJson ? "Hide" : "Inspect"} TelemetryWorldState JSON
              </button>

              {showWorldJson && (
                <pre className="mt-3 max-h-96 overflow-auto text-[11px] font-mono text-slate-800 bg-slate-50 border border-slate-200 rounded-lg p-4">
                  {JSON.stringify(result.world_state, null, 2)}
                </pre>
              )}
            </div>
          </div>
        )}
      </section>
    </div>
  );
}

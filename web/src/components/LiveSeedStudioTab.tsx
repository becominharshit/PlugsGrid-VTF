"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  Activity,
  AlertCircle,
  BookmarkCheck,
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  Eye,
  Lock,
  Play,
  Shuffle,
} from "lucide-react";
import type {
  DifficultyTier,
  GenerateResponsePayload,
  TaskType,
  ThemeMode,
} from "@/types/report";
import { NeonInputBox } from "@/components/NeonInputBox";
import { PulseMatrixLoader } from "@/components/PulseMatrixLoader";
import { gradeHumanGuess, type HumanGradeResult } from "@/lib/rlvr-export";
import { useAuth } from "@/lib/auth-context";
import { insertSavedSeed } from "@/lib/supabase";

const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL?.replace(/\/+$/, "") ||
  "http://localhost:8000";

const REQUEST_TIMEOUT_MS = 90_000;
const PRESET_SEEDS = [2026, 2037, 2080, 2090, 2106] as const;

interface LiveSeedStudioTabProps {
  initialSeed?: number;
  initialTaskType?: TaskType;
  initialDifficulty?: DifficultyTier;
  initialTheme?: ThemeMode;
}

export function LiveSeedStudioTab({
  initialSeed = 2026,
  initialTaskType = "curve_crossings",
  initialDifficulty = "medium",
  initialTheme = "icu_dark",
}: LiveSeedStudioTabProps) {
  const { user } = useAuth();

  const [seedText, setSeedText] = useState<string>(String(initialSeed));
  const [taskType, setTaskType] = useState<TaskType>(initialTaskType);
  const [difficulty, setDifficulty] = useState<DifficultyTier>(initialDifficulty);
  const [theme, setTheme] = useState<ThemeMode>(initialTheme);

  const [loading, setLoading] = useState<boolean>(false);
  const [elapsedSec, setElapsedSec] = useState<number>(0);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<GenerateResponsePayload | null>(null);

  // Human-vs-VLM Challenge Mode state
  const [humanGuess, setHumanGuess] = useState<string>("");
  const [gradeResult, setGradeResult] = useState<HumanGradeResult | null>(null);
  const [truthRevealed, setTruthRevealed] = useState<boolean>(false);
  const [humanScore, setHumanScore] = useState<{
    correct: number;
    attempted: number;
  }>({ correct: 0, attempted: 0 });

  // Workspace persistence & utility state
  const [savingRun, setSavingRun] = useState<boolean>(false);
  const [saveMessage, setSaveMessage] = useState<{
    tone: "ok" | "warn" | "err";
    text: string;
  } | null>(null);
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
    setSeedText(String(nextSeed));
  }

  async function handleGenerate(event: React.FormEvent) {
    event.preventDefault();
    const numericSeed = Number.parseInt(seedText.trim(), 10);
    const safeSeed =
      Number.isFinite(numericSeed) && numericSeed >= 0
        ? Math.min(999_999_999, numericSeed)
        : 2026;
    setSeedText(String(safeSeed));

    setLoading(true);
    setError(null);
    setCopiedSha(false);
    setHumanGuess("");
    setGradeResult(null);
    setTruthRevealed(false);
    setSaveMessage(null);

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
          seed: safeSeed,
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

  function handleCheckHumanGuess(event: React.FormEvent) {
    event.preventDefault();
    if (!result) return;

    const evaluated = gradeHumanGuess(
      humanGuess,
      result.ground_truth.exact_answer,
      result.ground_truth.answer_type
    );
    setGradeResult(evaluated);

    if (evaluated.category !== "EMPTY") {
      if (!truthRevealed) {
        setHumanScore((prev) => ({
          correct: prev.correct + (evaluated.isCorrect ? 1 : 0),
          attempted: prev.attempted + 1,
        }));
      }
      setTruthRevealed(true);
    }
  }

  async function handleSaveToWorkspace() {
    if (!result) return;
    if (!user) {
      setSaveMessage({
        tone: "warn",
        text: "Sign in to save deterministic seeds and challenge runs to your private Supabase workspace.",
      });
      return;
    }

    setSavingRun(true);
    setSaveMessage(null);
    const ws = result.world_state as Record<string, unknown>;
    const rawWsSeed = typeof ws.seed === "number" ? ws.seed : Number.parseInt(seedText, 10);
    const safeSeed =
      Number.isFinite(rawWsSeed) && rawWsSeed >= 0
        ? Math.min(999_999_999, Math.trunc(rawWsSeed))
        : 2026;
    const savedDifficulty =
      typeof ws.difficulty === "string" ? ws.difficulty : difficulty;
    const savedTaskType =
      typeof ws.task_type === "string" ? ws.task_type : taskType;
    const savedTheme = typeof ws.theme === "string" ? ws.theme : theme;

    const { error: insertErr } = await insertSavedSeed(user.id, {
      seed: safeSeed,
      difficulty: savedDifficulty,
      task_type: savedTaskType,
      theme: savedTheme,
      image_sha256: result.image_sha256,
      question: result.question,
      exact_answer: String(result.ground_truth.exact_answer),
      user_guess: gradeResult?.normalizedGuess || null,
    });

    setSavingRun(false);
    if (insertErr) {
      setSaveMessage({ tone: "err", text: insertErr });
    } else {
      setSaveMessage({
        tone: "ok",
        text: `Saved ${result.task_id} to My Saved Runs.`,
      });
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
    <div className="page-enter space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-line">
        <div className="space-y-1.5">
          <h1 className="text-3xl sm:text-4xl font-semibold tracking-tight text-ink">
            Studio
          </h1>
          <p className="text-sm text-secondary max-w-2xl">
            Generate a chart from a seed, answer the question, then check your result.
          </p>
        </div>

        {humanScore.attempted > 0 && (
          <div className="text-xs font-mono tabular-nums text-secondary bg-surface border border-line rounded-xl px-4 py-2.5 shrink-0">
            Session Score:{" "}
            <span className="text-success font-semibold">
              {humanScore.correct}/{humanScore.attempted}
            </span>{" "}
            (
            {Math.round((humanScore.correct / humanScore.attempted) * 100)}%)
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[minmax(280px,32%)_minmax(0,1fr)] gap-5 items-start">
        {/* Left: Seed Synthesis Control Console */}
        <section className="shining-border-card shining-border-subtle rounded-2xl p-6">
          <h2 className="text-base font-semibold text-ink">
            Chart settings
          </h2>
          <form onSubmit={handleGenerate} className="mt-5 space-y-5">
            <div>
              <label
                htmlFor="seed-input"
                className="block text-xs font-medium text-secondary mb-2"
              >
                Seed
              </label>
              <NeonInputBox active={loading}>
                <div className="flex items-center gap-2">
                  <input
                    id="seed-input"
                    type="number"
                    min={0}
                    max={999999999}
                    step={1}
                    value={seedText}
                    onChange={(e) => setSeedText(e.target.value)}
                    placeholder="Enter seed (e.g. 2026)"
                    className="min-w-0 flex-1 bg-transparent text-base font-mono tabular-nums text-ink placeholder:text-muted focus:outline-none"
                    required
                  />
                  <button
                    type="button"
                    onClick={handleRandomizeSeed}
                    aria-label="Randomize seed"
                    className="h-9 px-3 inline-flex items-center gap-1.5 text-xs font-medium text-ink bg-raised hover:bg-line border border-line-strong rounded-lg transition-colors whitespace-nowrap"
                  >
                    <Shuffle className="w-3.5 h-3.5 text-accent" />
                    Random
                  </button>
                </div>
              </NeonInputBox>

              <div role="group" aria-label="Seed presets" className="mt-2.5 flex flex-wrap items-center gap-1.5">
                {PRESET_SEEDS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    aria-pressed={seedText === String(preset)}
                    onClick={() => setSeedText(String(preset))}
                    className={`px-2 py-1 text-[11px] font-mono tabular-nums rounded-md border transition-colors ${
                      seedText === String(preset)
                        ? "bg-accent-soft border-accent-strong/50 text-accent"
                        : "bg-raised border-line text-secondary hover:text-ink"
                    }`}
                  >
                    {preset}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label
                htmlFor="task-type-select"
                className="block text-xs font-medium text-secondary mb-1.5"
              >
                Task type
              </label>
              <select
                id="task-type-select"
                value={taskType}
                onChange={(e) => setTaskType(e.target.value as TaskType)}
                className="w-full h-10 px-3 text-sm bg-surface border border-line rounded-xl text-ink focus:outline-none focus:ring-2 focus:ring-accent-strong"
              >
                <option value="curve_crossings">
                  Curve crossings
                </option>
                <option value="threshold_breach">
                  Threshold breach
                </option>
                <option value="counterfactual_peak">
                  Counterfactual peak
                </option>
              </select>
            </div>

            <div>
              <span className="block text-xs font-medium text-secondary mb-1.5">
                Difficulty
              </span>
              <div className="grid grid-cols-3 gap-1.5 p-1 bg-surface border border-line rounded-xl">
                {(["easy", "medium", "hard"] as const).map((tier) => (
                  <button
                    key={tier}
                    type="button"
                    aria-pressed={difficulty === tier}
                    onClick={() => setDifficulty(tier)}
                    className={`py-2 text-xs font-semibold capitalize rounded-lg transition-colors ${
                      difficulty === tier
                        ? "bg-accent-soft text-accent border border-accent-strong/40"
                        : "text-secondary hover:text-ink border border-transparent"
                    }`}
                  >
                    {tier}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <span className="block text-xs font-medium text-secondary mb-1.5">
                Chart theme
              </span>
              <div className="grid grid-cols-2 gap-1.5 p-1 bg-surface border border-line rounded-xl">
                <button
                  type="button"
                  aria-pressed={theme === "icu_dark"}
                  onClick={() => setTheme("icu_dark")}
                  className={`py-2 text-xs font-semibold rounded-lg transition-colors ${
                    theme === "icu_dark"
                      ? "bg-accent-soft text-accent border border-accent-strong/40"
                      : "text-secondary hover:text-ink border border-transparent"
                  }`}
                >
                  ICU Dark
                </button>
                <button
                  type="button"
                  aria-pressed={theme === "clinical_light"}
                  onClick={() => setTheme("clinical_light")}
                  className={`py-2 text-xs font-semibold rounded-lg transition-colors ${
                    theme === "clinical_light"
                      ? "bg-accent-soft text-accent border border-accent-strong/40"
                      : "text-secondary hover:text-ink border border-transparent"
                  }`}
                >
                  Clinical Light
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full h-11 px-4 inline-flex items-center justify-center gap-2 text-sm font-semibold primary-action disabled:opacity-60 rounded-xl transition-all"
            >
              <Play className="w-4 h-4 fill-current" />
              {loading ? "Generating…" : "Generate chart"}
            </button>

            {loading && result && (
              <div className="pt-1 flex flex-col items-center gap-3">
                <PulseMatrixLoader label="Generating chart…" compact />
              </div>
            )}
          </form>
        </section>

        {/* Right: Rendered Chart, Challenge Mode & Ground-Truth Inspector */}
        <section aria-label="Chart preview" className="min-w-0 bg-surface border border-line rounded-2xl p-4 sm:p-6">
          {loading && !result ? (
            <div className="min-h-[310px] sm:min-h-[420px] flex flex-col items-center justify-center gap-4 text-center">
              <PulseMatrixLoader label="Generating chart…" />
              {elapsedSec >= 4 && (
                <p className="text-xs text-muted">The generator can take up to a minute to start.</p>
              )}
            </div>
          ) : error ? (
            <div className="bg-danger/[0.07] border border-danger/30 rounded-xl p-5 flex items-start gap-3">
              <AlertCircle className="w-5 h-5 text-danger shrink-0 mt-0.5" />
              <div className="space-y-1.5">
                <h3 className="text-sm font-semibold text-ink">
                  Couldn’t generate the chart
                </h3>
                <p className="text-xs text-[#FFB4C2] leading-relaxed">
                  {error}
                </p>
              </div>
            </div>
          ) : !result ? (
            <div className="min-h-[310px] sm:min-h-[420px] flex flex-col items-center justify-center text-center px-4 space-y-4">
              <span className="sample-icon">
                <Activity size={17} aria-hidden="true" />
              </span>
              <div className="space-y-1.5 max-w-md">
                <p className="text-sm font-semibold text-ink">
                  Chart preview
                </p>
                <p className="text-xs text-secondary leading-relaxed">
                  Choose your settings and generate a chart to start.
                </p>
              </div>
            </div>
          ) : (
            <div className="space-y-6">
              {/* Rendered 768x512 Chart */}
              <div className="border border-line rounded-xl overflow-hidden bg-canvas">
                <img
                  src={result.image_data_url}
                  alt={`Generated PulseGrid chart ${result.task_id}`}
                  referrerPolicy="no-referrer"
                  className="w-full h-auto block"
                />
              </div>

              {/* Human-vs-VLM Challenge Card */}
              <div className="shining-border-card rounded-2xl p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-semibold text-accent">
                    {truthRevealed ? (
                      <Eye className="w-4 h-4 text-success" />
                    ) : (
                      <Lock className="w-4 h-4 text-accent" />
                    )}
                    <span>
                      {truthRevealed
                        ? "Mathematical Ground Truth Unlocked"
                        : "Human-vs-VLM Challenge — Ground Truth Locked"}
                    </span>
                  </div>
                  <span className="text-[11px] font-mono text-muted">
                    Answer type: {result.ground_truth.answer_type}
                  </span>
                </div>

                <p className="text-sm text-ink leading-relaxed">
                  {result.question}
                </p>

                {result.allowed_choices && result.allowed_choices.length > 0 && (
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[11px] text-muted">Choices:</span>
                    {result.allowed_choices.map((choice) => (
                      <button
                        key={choice}
                        type="button"
                        onClick={() => setHumanGuess(choice)}
                        className={`px-2.5 py-1 text-xs font-mono rounded-lg border transition-colors ${
                          humanGuess === choice
                            ? "bg-accent-soft border-accent-strong/50 text-accent"
                            : "bg-raised border-line text-secondary hover:text-ink"
                        }`}
                      >
                        {choice}
                      </button>
                    ))}
                  </div>
                )}

                <form onSubmit={handleCheckHumanGuess} className="space-y-3">
                  <NeonInputBox>
                    <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
                      <label htmlFor="human-guess-input" className="sr-only">
                        Your visual answer
                      </label>
                      <input
                        id="human-guess-input"
                        type="text"
                        value={humanGuess}
                        onChange={(e) => setHumanGuess(e.target.value)}
                        placeholder={
                          result.ground_truth.answer_type === "int"
                            ? "Enter your exact integer count..."
                            : "Enter exact sensor name (e.g. Sensor-C)..."
                        }
                        className="flex-1 bg-transparent text-sm font-mono text-ink placeholder:text-muted focus:outline-none"
                      />
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="submit"
                          className="h-9 px-4 text-xs font-semibold primary-action rounded-lg transition-all whitespace-nowrap"
                        >
                          Check Answer
                        </button>
                        {!truthRevealed && (
                          <button
                            type="button"
                            onClick={() => setTruthRevealed(true)}
                            className="h-9 px-3.5 text-xs font-semibold text-ink bg-raised hover:bg-line border border-line-strong rounded-lg transition-colors whitespace-nowrap"
                          >
                            Reveal Math Truth
                          </button>
                        )}
                      </div>
                    </div>
                  </NeonInputBox>
                </form>

                {gradeResult && (
                  <div
                    className={`rounded-xl px-4 py-3 text-xs font-mono border ${
                      gradeResult.isCorrect
                        ? "bg-success/[0.08] border-success/35 text-success"
                        : gradeResult.category === "OFF_BY_ONE"
                        ? "bg-accent/[0.08] border-accent/35 text-accent"
                        : "bg-danger/[0.08] border-danger/35 text-danger"
                    }`}
                  >
                    {gradeResult.message}
                  </div>
                )}

                {truthRevealed && (
                  <div className="pt-3 border-t border-line space-y-3">
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <span className="text-xs font-medium text-secondary">
                        Deterministic Ground Truth
                      </span>
                      <span className="text-xl font-bold font-mono tabular-nums text-success">
                        {String(result.ground_truth.exact_answer)}
                      </span>
                    </div>
                    <pre className="text-[11px] font-mono text-secondary bg-canvas border border-line rounded-xl p-3.5 overflow-x-auto">
                      {JSON.stringify(
                        result.ground_truth.intermediate_steps,
                        null,
                        2
                      )}
                    </pre>
                  </div>
                )}
              </div>

              {/* Workspace Save Action Row */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-raised border border-line rounded-xl p-4">
                <div className="space-y-0.5">
                  <p className="text-xs font-semibold text-ink">
                    Save this chart and your answer
                  </p>
                  {saveMessage && (
                    <p
                      role="status"
                      className={`text-xs ${
                        saveMessage.tone === "ok"
                          ? "text-success"
                          : saveMessage.tone === "warn"
                          ? "text-accent"
                          : "text-danger"
                      }`}
                    >
                      {saveMessage.text}{" "}
                      {saveMessage.tone === "warn" && (
                        <Link
                          href="/login"
                          className="underline text-accent hover:text-accent"
                        >
                          Go to Sign In
                        </Link>
                      )}
                    </p>
                  )}
                </div>

                <button
                  type="button"
                  onClick={handleSaveToWorkspace}
                  disabled={savingRun}
                  className="inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-semibold text-ink bg-accent-soft hover:bg-accent-soft border border-accent-strong/45 rounded-xl transition-colors whitespace-nowrap shrink-0 disabled:opacity-60"
                >
                  <BookmarkCheck className="w-4 h-4 text-accent" />
                  {savingRun ? "Saving…" : "Save seed"}
                </button>
              </div>

              {/* SHA-256 & Post-Render Sanity Verifier */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="bg-raised border border-line rounded-xl p-4 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-ink">
                      Image SHA-256
                    </span>
                    <button
                      type="button"
                      onClick={() => handleCopySha(result.image_sha256)}
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-accent hover:text-accent"
                    >
                      {copiedSha ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-success" />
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
                  <p className="text-xs font-mono text-secondary break-all">
                    {result.image_sha256}
                  </p>
                  <p className="text-[11px] font-mono text-muted">
                    Task ID: {result.task_id}
                  </p>
                </div>

                <div className="bg-raised border border-line rounded-xl p-4 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-ink">
                      Post-Render Sanity Verifier
                    </span>
                    <span
                      className={`text-xs font-mono font-bold ${
                        result.sanity.passed
                          ? "text-success"
                          : "text-danger"
                      }`}
                    >
                      {result.sanity.passed ? "PASSED" : "FAILED"}
                    </span>
                  </div>
                  <p className="text-xs font-mono tabular-nums text-secondary">
                    {result.sanity.width}×{result.sanity.height} px · contrast σ
                    = {result.sanity.contrast_std.toFixed(2)}
                  </p>
                  <div className="flex flex-wrap gap-x-3 gap-y-1 pt-1">
                    {Object.entries(result.sanity.checks).map(([key, ok]) => (
                      <span
                        key={key}
                        className={`text-[11px] font-mono ${
                          ok ? "text-success" : "text-danger"
                        }`}
                      >
                        {ok ? "✓" : "✗"} {key}
                      </span>
                    ))}
                  </div>
                </div>
              </div>

              {/* Collapsible TelemetryWorldState JSON */}
              <div className="border-t border-line pt-4">
                <button
                  type="button"
                  onClick={() => setShowWorldJson((open) => !open)}
                  aria-expanded={showWorldJson}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-secondary hover:text-accent transition-colors"
                >
                  {showWorldJson ? (
                    <ChevronDown className="w-4 h-4" />
                  ) : (
                    <ChevronRight className="w-4 h-4" />
                  )}
                  {showWorldJson ? "Hide" : "Inspect"} TelemetryWorldState JSON
                </button>

                {showWorldJson && (
                  <pre className="mt-3 max-h-96 overflow-auto text-[11px] font-mono text-secondary bg-canvas border border-line rounded-xl p-4">
                    {JSON.stringify(result.world_state, null, 2)}
                  </pre>
                )}
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

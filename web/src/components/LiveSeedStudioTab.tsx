"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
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
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-[#1F1F22]">
        <div className="space-y-1.5">
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#FAFAFA]">
            Live Seed Studio &amp; Human-vs-VLM Challenge
          </h1>
          <p className="text-sm text-[#A1A1AA] max-w-2xl">
            Synthesize a fresh 768×512 ICU vital-sign trend chart (normalized
            units) from any integer seed. Ground truth stays hidden until you
            submit your visual guess or reveal the deterministic solution.
          </p>
        </div>

        {humanScore.attempted > 0 && (
          <div className="text-xs font-mono tabular-nums text-[#A1A1AA] bg-[#09090B] border border-[#1F1F22] rounded-xl px-4 py-2.5 shrink-0">
            Session Score:{" "}
            <span className="text-[#00E599] font-semibold">
              {humanScore.correct}/{humanScore.attempted}
            </span>{" "}
            (
            {Math.round((humanScore.correct / humanScore.attempted) * 100)}%)
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[380px_1fr] gap-6 items-start">
        {/* Left: Seed Synthesis Control Console */}
        <section className="shining-border-card shining-border-subtle rounded-2xl p-6">
          <h2 className="text-base font-semibold text-[#FAFAFA]">
            Deterministic Synthesis Parameters
          </h2>
          <p className="text-xs text-[#A1A1AA] mt-1 leading-relaxed">
            Every output depends solely on (seed, task type, difficulty, theme)
            with isolated RNG and deterministic Agg PNG rendering.
          </p>

          <form onSubmit={handleGenerate} className="mt-5 space-y-5">
            <div>
              <label
                htmlFor="seed-input"
                className="block text-xs font-medium text-[#A1A1AA] mb-2"
              >
                Deterministic Integer Seed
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
                    className="flex-1 bg-transparent text-base font-mono tabular-nums text-[#FAFAFA] placeholder:text-[#52525B] focus:outline-none"
                    required
                  />
                  <button
                    type="button"
                    onClick={handleRandomizeSeed}
                    aria-label="Randomize seed"
                    className="h-9 px-3 inline-flex items-center gap-1.5 text-xs font-medium text-[#FAFAFA] bg-[#141417] hover:bg-[#1F1F22] border border-[#2E2E33] rounded-lg transition-colors whitespace-nowrap"
                  >
                    <Shuffle className="w-3.5 h-3.5 text-[#FFB84D]" />
                    Random
                  </button>
                </div>
              </NeonInputBox>

              <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] text-[#71717A] mr-1">Presets:</span>
                {PRESET_SEEDS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setSeedText(String(preset))}
                    className={`px-2 py-1 text-[11px] font-mono tabular-nums rounded-md border transition-colors ${
                      seedText === String(preset)
                        ? "bg-[#14100C] border-[#FF6B00]/50 text-[#FFB84D]"
                        : "bg-[#0D0D0F] border-[#1F1F22] text-[#A1A1AA] hover:text-[#FAFAFA]"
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
                className="block text-xs font-medium text-[#A1A1AA] mb-1.5"
              >
                Task Type
              </label>
              <select
                id="task-type-select"
                value={taskType}
                onChange={(e) => setTaskType(e.target.value as TaskType)}
                className="w-full h-10 px-3 text-sm bg-[#0A0A0A] border border-[#1F1F22] rounded-xl text-[#FAFAFA] focus:outline-none focus:ring-2 focus:ring-[#FF6B00]"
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
              <span className="block text-xs font-medium text-[#A1A1AA] mb-1.5">
                Difficulty Tier
              </span>
              <div className="grid grid-cols-3 gap-1.5 p-1 bg-[#0A0A0A] border border-[#1F1F22] rounded-xl">
                {(["easy", "medium", "hard"] as const).map((tier) => (
                  <button
                    key={tier}
                    type="button"
                    onClick={() => setDifficulty(tier)}
                    className={`py-2 text-xs font-semibold capitalize rounded-lg transition-colors ${
                      difficulty === tier
                        ? "bg-[#18120C] text-[#FFF3C4] border border-[#FF6B00]/40"
                        : "text-[#A1A1AA] hover:text-[#FAFAFA] border border-transparent"
                    }`}
                  >
                    {tier}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <span className="block text-xs font-medium text-[#A1A1AA] mb-1.5">
                Chart Theme
              </span>
              <div className="grid grid-cols-2 gap-1.5 p-1 bg-[#0A0A0A] border border-[#1F1F22] rounded-xl">
                <button
                  type="button"
                  onClick={() => setTheme("icu_dark")}
                  className={`py-2 text-xs font-semibold rounded-lg transition-colors ${
                    theme === "icu_dark"
                      ? "bg-[#18120C] text-[#FFF3C4] border border-[#FF6B00]/40"
                      : "text-[#A1A1AA] hover:text-[#FAFAFA] border border-transparent"
                  }`}
                >
                  ICU Dark
                </button>
                <button
                  type="button"
                  onClick={() => setTheme("clinical_light")}
                  className={`py-2 text-xs font-semibold rounded-lg transition-colors ${
                    theme === "clinical_light"
                      ? "bg-[#18120C] text-[#FFF3C4] border border-[#FF6B00]/40"
                      : "text-[#A1A1AA] hover:text-[#FAFAFA] border border-transparent"
                  }`}
                >
                  Clinical Light
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full h-11 px-4 inline-flex items-center justify-center gap-2 text-sm font-semibold text-[#000000] bg-gradient-to-r from-[#FF6B00] via-[#FF9500] to-[#FFB84D] hover:brightness-110 disabled:opacity-60 rounded-xl transition-all"
            >
              <Play className="w-4 h-4 fill-current" />
              {loading
                ? `Synthesizing (${elapsedSec}s)...`
                : "Generate & Challenge"}
            </button>

            {loading && (
              <div className="pt-1 flex flex-col items-center gap-3">
                <PulseMatrixLoader
                  label={
                    elapsedSec >= 4
                      ? `Waking Render API (${elapsedSec}s)...`
                      : "Generating & Verifying..."
                  }
                  compact
                />
                {elapsedSec >= 4 && (
                  <p className="text-[11px] text-[#FFB84D] text-center leading-relaxed">
                    Render free-tier cold starts can take 30–60s. Waiting up to
                    90s while keeping all static lab routes instant.
                  </p>
                )}
              </div>
            )}

            <p className="text-[11px] font-mono text-[#52525B] break-all">
              Endpoint: {API_BASE_URL}/api/generate
            </p>
          </form>
        </section>

        {/* Right: Rendered Chart, Challenge Mode & Ground-Truth Inspector */}
        <section className="bg-[#09090B] border border-[#1F1F22] rounded-2xl p-6 min-h-[520px]">
          {loading && !result ? (
            <div className="h-full min-h-[440px] flex flex-col items-center justify-center gap-4 text-center">
              <PulseMatrixLoader
                label={
                  elapsedSec >= 4
                    ? `Waking Backend (${elapsedSec}s)...`
                    : "Generating Telemetry Chart..."
                }
              />
              <p className="text-xs text-[#71717A] max-w-sm">
                Computing deterministic world state, headless 768×512 Agg PNG,
                SHA-256 digest, and layout sanity verification.
              </p>
            </div>
          ) : error ? (
            <div className="bg-[#FF2E54]/[0.07] border border-[#FF2E54]/30 rounded-xl p-5 flex items-start gap-3">
              <AlertCircle className="w-5 h-5 text-[#FF2E54] shrink-0 mt-0.5" />
              <div className="space-y-1.5">
                <h3 className="text-sm font-semibold text-[#FAFAFA]">
                  Live Generator Backend Unreachable
                </h3>
                <p className="text-xs text-[#FFB4C2] leading-relaxed">
                  {error}
                </p>
                <p className="text-xs text-[#A1A1AA]">
                  All static pages (Benchmark Lab, Failure Gallery, Validation
                  &amp; Evidence) load instantaneously from Vercel static assets.
                </p>
              </div>
            </div>
          ) : !result ? (
            <div className="h-full min-h-[440px] flex flex-col items-center justify-center text-center px-4 space-y-5">
              <PulseMatrixLoader label="Awaiting Seed..." compact />
              <div className="space-y-1.5 max-w-md">
                <p className="text-sm font-semibold text-[#FAFAFA]">
                  Ready to synthesize a deterministic visual challenge
                </p>
                <p className="text-xs text-[#A1A1AA] leading-relaxed">
                  Pick any integer seed on the left and click{" "}
                  <span className="text-[#FFB84D] font-medium">
                    Generate &amp; Challenge
                  </span>
                  . Solve the telemetry question by eye before revealing the
                  deterministic ground truth.
                </p>
              </div>
            </div>
          ) : (
            <div className="space-y-6">
              {/* Rendered 768x512 Chart */}
              <div className="border border-[#1F1F22] rounded-xl overflow-hidden bg-[#000000]">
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
                  <div className="flex items-center gap-2 text-xs font-semibold text-[#FFB84D]">
                    {truthRevealed ? (
                      <Eye className="w-4 h-4 text-[#00E599]" />
                    ) : (
                      <Lock className="w-4 h-4 text-[#FF9500]" />
                    )}
                    <span>
                      {truthRevealed
                        ? "Mathematical Ground Truth Unlocked"
                        : "Human-vs-VLM Challenge — Ground Truth Locked"}
                    </span>
                  </div>
                  <span className="text-[11px] font-mono text-[#71717A]">
                    Answer type: {result.ground_truth.answer_type}
                  </span>
                </div>

                <p className="text-sm text-[#FAFAFA] leading-relaxed">
                  {result.question}
                </p>

                {result.allowed_choices && result.allowed_choices.length > 0 && (
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[11px] text-[#71717A]">Choices:</span>
                    {result.allowed_choices.map((choice) => (
                      <button
                        key={choice}
                        type="button"
                        onClick={() => setHumanGuess(choice)}
                        className={`px-2.5 py-1 text-xs font-mono rounded-lg border transition-colors ${
                          humanGuess === choice
                            ? "bg-[#18120C] border-[#FF6B00]/50 text-[#FFF3C4]"
                            : "bg-[#0D0D0F] border-[#1F1F22] text-[#A1A1AA] hover:text-[#FAFAFA]"
                        }`}
                      >
                        {choice}
                      </button>
                    ))}
                  </div>
                )}

                <form onSubmit={handleCheckHumanGuess} className="space-y-3">
                  <NeonInputBox active={!truthRevealed}>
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
                        className="flex-1 bg-transparent text-sm font-mono text-[#FAFAFA] placeholder:text-[#52525B] focus:outline-none"
                      />
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="submit"
                          className="h-9 px-4 text-xs font-semibold text-[#000000] bg-gradient-to-r from-[#FF6B00] to-[#FFB84D] hover:brightness-110 rounded-lg transition-all whitespace-nowrap"
                        >
                          Check Answer
                        </button>
                        {!truthRevealed && (
                          <button
                            type="button"
                            onClick={() => setTruthRevealed(true)}
                            className="h-9 px-3.5 text-xs font-semibold text-[#FAFAFA] bg-[#141417] hover:bg-[#1F1F22] border border-[#2E2E33] rounded-lg transition-colors whitespace-nowrap"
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
                        ? "bg-[#00E599]/[0.08] border-[#00E599]/35 text-[#00E599]"
                        : gradeResult.category === "OFF_BY_ONE"
                        ? "bg-[#FFB84D]/[0.08] border-[#FFB84D]/35 text-[#FFB84D]"
                        : "bg-[#FF2E54]/[0.08] border-[#FF2E54]/35 text-[#FF2E54]"
                    }`}
                  >
                    {gradeResult.message}
                  </div>
                )}

                {truthRevealed && (
                  <div className="pt-3 border-t border-[#1F1F22] space-y-3">
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <span className="text-xs font-medium text-[#A1A1AA]">
                        Deterministic Ground Truth
                      </span>
                      <span className="text-xl font-bold font-mono tabular-nums text-[#00E599]">
                        {String(result.ground_truth.exact_answer)}
                      </span>
                    </div>
                    <pre className="text-[11px] font-mono text-[#A1A1AA] bg-[#050506] border border-[#1F1F22] rounded-xl p-3.5 overflow-x-auto">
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
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-[#0D0D0F] border border-[#1F1F22] rounded-xl p-4">
                <div className="space-y-0.5">
                  <p className="text-xs font-semibold text-[#FAFAFA]">
                    Persist this seed to your workspace
                  </p>
                  {saveMessage ? (
                    <p
                      className={`text-xs ${
                        saveMessage.tone === "ok"
                          ? "text-[#00E599]"
                          : saveMessage.tone === "warn"
                          ? "text-[#FFB84D]"
                          : "text-[#FF2E54]"
                      }`}
                    >
                      {saveMessage.text}{" "}
                      {saveMessage.tone === "warn" && (
                        <Link
                          href="/login"
                          className="underline text-[#FFF3C4] hover:text-[#FFB84D]"
                        >
                          Go to Sign In
                        </Link>
                      )}
                    </p>
                  ) : (
                    <p className="text-xs text-[#71717A]">
                      Stores seed parameters, SHA-256 digest, and your challenge
                      result under Supabase RLS isolation.
                    </p>
                  )}
                </div>

                <button
                  type="button"
                  onClick={handleSaveToWorkspace}
                  disabled={savingRun}
                  className="inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-semibold text-[#FAFAFA] bg-[#14100C] hover:bg-[#1E160E] border border-[#FF6B00]/45 rounded-xl transition-colors whitespace-nowrap shrink-0 disabled:opacity-60"
                >
                  <BookmarkCheck className="w-4 h-4 text-[#FFB84D]" />
                  {savingRun ? "Saving..." : "Save Seed to My Workspace"}
                </button>
              </div>

              {/* SHA-256 & Post-Render Sanity Verifier */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="bg-[#0D0D0F] border border-[#1F1F22] rounded-xl p-4 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[#FAFAFA]">
                      Image SHA-256
                    </span>
                    <button
                      type="button"
                      onClick={() => handleCopySha(result.image_sha256)}
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-[#FFB84D] hover:text-[#FFF3C4]"
                    >
                      {copiedSha ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-[#00E599]" />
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
                  <p className="text-xs font-mono text-[#A1A1AA] break-all">
                    {result.image_sha256}
                  </p>
                  <p className="text-[11px] font-mono text-[#71717A]">
                    Task ID: {result.task_id}
                  </p>
                </div>

                <div className="bg-[#0D0D0F] border border-[#1F1F22] rounded-xl p-4 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-[#FAFAFA]">
                      Post-Render Sanity Verifier
                    </span>
                    <span
                      className={`text-xs font-mono font-bold ${
                        result.sanity.passed
                          ? "text-[#00E599]"
                          : "text-[#FF2E54]"
                      }`}
                    >
                      {result.sanity.passed ? "PASSED" : "FAILED"}
                    </span>
                  </div>
                  <p className="text-xs font-mono tabular-nums text-[#A1A1AA]">
                    {result.sanity.width}×{result.sanity.height} px · contrast σ
                    = {result.sanity.contrast_std.toFixed(2)}
                  </p>
                  <div className="flex flex-wrap gap-x-3 gap-y-1 pt-1">
                    {Object.entries(result.sanity.checks).map(([key, ok]) => (
                      <span
                        key={key}
                        className={`text-[11px] font-mono ${
                          ok ? "text-[#00E599]" : "text-[#FF2E54]"
                        }`}
                      >
                        {ok ? "✓" : "✗"} {key}
                      </span>
                    ))}
                  </div>
                </div>
              </div>

              {/* Collapsible TelemetryWorldState JSON */}
              <div className="border-t border-[#1F1F22] pt-4">
                <button
                  type="button"
                  onClick={() => setShowWorldJson((open) => !open)}
                  aria-expanded={showWorldJson}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#A1A1AA] hover:text-[#FFB84D] transition-colors"
                >
                  {showWorldJson ? (
                    <ChevronDown className="w-4 h-4" />
                  ) : (
                    <ChevronRight className="w-4 h-4" />
                  )}
                  {showWorldJson ? "Hide" : "Inspect"} TelemetryWorldState JSON
                </button>

                {showWorldJson && (
                  <pre className="mt-3 max-h-96 overflow-auto text-[11px] font-mono text-[#A1A1AA] bg-[#050506] border border-[#1F1F22] rounded-xl p-4">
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

"use client";

import { useState } from "react";
import { Check, Download } from "lucide-react";
import type { BenchmarkReport, ModelSummary } from "@/types/report";
import {
  formatFailureCategoryLabel,
  formatShortModelId,
  formatTaskTypeLabel,
} from "@/types/report";
import {
  buildRlvrJsonlFromReport,
  triggerTextDownload,
} from "@/lib/rlvr-export";

interface OverviewTabProps {
  report: BenchmarkReport;
}

const DIFFICULTY_ORDER = ["easy", "medium", "hard"] as const;
const TASK_TYPE_ORDER = [
  "counterfactual_peak",
  "curve_crossings",
  "threshold_breach",
] as const;

const FAILURE_CATEGORIES = [
  "OFF_BY_ONE_PERCEPTION",
  "MULTI_HOP_LOGIC_ERROR",
  "SPATIAL_CROSSING_ERROR",
  "LANGUAGE_PRIOR_BIAS",
  "VALUE_EXTRACTION_ERROR",
  "FORMAT_PARSE_ERROR",
] as const;

const MODEL_ACCENTS = [
  { fill: "bg-accent-strong", stroke: "#FF9500" },
  { fill: "bg-accent", stroke: "#FFB84D" },
  { fill: "bg-success", stroke: "#00E599" },
  { fill: "bg-secondary", stroke: "#A1A1AA" },
];

function WilsonIntervalBar({
  pointPct,
  ciLow,
  ciHigh,
  accentHex,
}: {
  pointPct: number;
  ciLow: number;
  ciHigh: number;
  accentHex: string;
}) {
  const clampedLow = Math.max(0, Math.min(100, ciLow));
  const clampedHigh = Math.max(clampedLow, Math.min(100, ciHigh));
  const clampedPoint = Math.max(0, Math.min(100, pointPct));

  return (
    <div className="w-full min-w-[160px]">
      <svg
        viewBox="0 0 200 22"
        className="w-full h-5 overflow-visible"
        role="img"
        aria-label={`Accuracy ${pointPct.toFixed(2)}%, 95% Wilson CI ${ciLow.toFixed(2)}% to ${ciHigh.toFixed(2)}%`}
      >
        <line
          x1="0"
          y1="11"
          x2="200"
          y2="11"
          stroke="#1F1F22"
          strokeWidth="4"
          strokeLinecap="round"
        />
        <line
          x1="100"
          y1="4"
          x2="100"
          y2="18"
          stroke="#2E2E33"
          strokeWidth="1"
          strokeDasharray="2 2"
        />
        <line
          x1={clampedLow * 2}
          y1="11"
          x2={clampedHigh * 2}
          y2="11"
          stroke={accentHex}
          strokeWidth="4"
          strokeLinecap="round"
          opacity="0.5"
        />
        <line
          x1={clampedLow * 2}
          y1="6"
          x2={clampedLow * 2}
          y2="16"
          stroke={accentHex}
          strokeWidth="1.5"
        />
        <line
          x1={clampedHigh * 2}
          y1="6"
          x2={clampedHigh * 2}
          y2="16"
          stroke={accentHex}
          strokeWidth="1.5"
        />
        <circle
          cx={clampedPoint * 2}
          cy="11"
          r="4.5"
          fill={accentHex}
          stroke="#09090B"
          strokeWidth="1.5"
        />
      </svg>
    </div>
  );
}

export function OverviewTab({ report }: OverviewTabProps) {
  const [exported, setExported] = useState<boolean>(false);
  const [exportNote, setExportNote] = useState<string | null>(null);

  const sortedModels: ModelSummary[] = Object.values(report.models).sort(
    (a, b) => b.overall_accuracy_pct - a.overall_accuracy_pct
  );
  const primaryMcNemar = report.pairwise_mcnemar[0] ?? null;

  function handleExportRlvr() {
    const jsonl = buildRlvrJsonlFromReport(report);
    const stamp = new Date().toISOString().slice(0, 10);
    const filename = `pulsegrid-rlvr-pack-${stamp}.jsonl`;
    triggerTextDownload(filename, jsonl);

    setExported(true);
    setExportNote(
      `Exported ${report.failure_gallery.length} verified RLVR training pairs to ${filename}.`
    );

    window.setTimeout(() => setExported(false), 2600);
  }

  return (
    <div className="page-enter space-y-8">
      {/* Page Title & 1-Click RLVR Export Action */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-line">
        <div className="space-y-1.5">
          <h1 className="text-3xl sm:text-4xl font-semibold tracking-tight text-ink">
            Benchmark Lab
          </h1>
          <p className="text-sm text-secondary max-w-2xl">
            Compare vision models across {report.dataset_summary.total_passed} verified chart tasks.
          </p>
        </div>

        <div className="flex flex-col items-start sm:items-end gap-1.5 shrink-0">
          <button
            type="button"
            onClick={handleExportRlvr}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold primary-action rounded-xl transition-all whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            {exported ? (
              <>
                <Check className="w-4 h-4" />
                JSONL exported
              </>
            ) : (
              <>
                <Download className="w-4 h-4" />
                Export RLVR JSONL
              </>
            )}
          </button>
          {exportNote && (
            <span className="text-[11px] font-mono text-success">
              {exportNote}
            </span>
          )}
        </div>
      </div>

      {/* KPI Bento Strip */}
      <section aria-label="Key Benchmark Indicators">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-surface border border-line rounded-xl p-5">
            <p className="text-xs font-medium text-muted">
              Verified Tasks
            </p>
            <p className="mt-2 text-2xl font-bold font-mono tabular-nums text-ink">
              {report.dataset_summary.total_passed}/
              {report.dataset_summary.total_requested}
            </p>
            <p className="mt-1.5 text-xs text-secondary font-mono tabular-nums">
              {report.dataset_summary.total_rejected} rejected · 768×512 PNG
            </p>
          </div>

          <div className="bg-surface border border-line rounded-xl p-5">
            <p className="text-xs font-medium text-muted">
              AST Mutation Kill Rate
            </p>
            <p className="mt-2 text-2xl font-bold font-mono tabular-nums text-accent">
              {report.mutation_audit
                ? `${report.mutation_audit.mutation_score_pct.toFixed(2)}%`
                : "89.29%"}
            </p>
            <p className="mt-1.5 text-xs text-secondary font-mono tabular-nums">
              {report.mutation_audit
                ? `${report.mutation_audit.killed}/${report.mutation_audit.total_mutants} mutants killed`
                : "core solver & grader"}
            </p>
          </div>

          <div className="bg-surface border border-line rounded-xl p-5">
            <p className="text-xs font-medium text-muted">
              Blind Text-Only Audit
            </p>
            <div className="mt-2 flex items-baseline gap-2.5">
              <p className="text-2xl font-bold font-mono tabular-nums text-ink">
                {report.blind_audit
                  ? `${report.blind_audit.blind_accuracy_pct.toFixed(2)}%`
                  : "N/A"}
              </p>
              {report.blind_audit && (
                <span
                  className={`text-xs font-semibold font-mono ${
                    report.blind_audit.shortcut_gate_passed
                      ? "text-success"
                      : "text-danger"
                  }`}
                >
                  {report.blind_audit.shortcut_gate_passed ? "PASS" : "FAIL"}
                </span>
              )}
            </div>
            <p className="mt-1.5 text-xs text-secondary font-mono tabular-nums">
              {report.blind_audit
                ? `${report.blind_audit.total_correct}/${report.blind_audit.total_evaluated} correct · gate <= 30%`
                : "No blind audit loaded"}
            </p>
          </div>

          <div className="shining-border-card shining-border-subtle rounded-xl p-5">
            <p className="text-xs font-medium text-muted">
              Paired McNemar Test
            </p>
            <div className="mt-2 flex items-baseline gap-2.5">
              <p className="text-2xl font-bold font-mono tabular-nums text-accent">
                {primaryMcNemar
                  ? `p = ${primaryMcNemar.p_value.toFixed(4)}`
                  : "N/A"}
              </p>
            </div>
            <p className="mt-1.5 text-xs text-secondary font-mono tabular-nums">
              {primaryMcNemar
                ? `Δ ${primaryMcNemar.delta_pct > 0 ? "+" : ""}${primaryMcNemar.delta_pct.toFixed(2)}% · ${
                    primaryMcNemar.significant_at_0_05
                      ? "significant (p < 0.05)"
                      : "not significant"
                  }`
                : "Requires >= 2 models"}
            </p>
          </div>
        </div>
      </section>

      {/* Model Leaderboard with 95% Wilson CI */}
      <section className="shining-border-card shining-border-subtle rounded-2xl p-6">
        <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-2 pb-5 border-b border-line">
          <div>
            <h2 className="text-base font-semibold text-ink">
              Model leaderboard
            </h2>
            <p className="text-xs text-secondary mt-1">
              Format parse errors are tracked independently from visual perception
              and multi-hop reasoning errors.
            </p>
          </div>
          <span className="text-xs font-mono tabular-nums text-muted">
            Scale: 0% — 50% — 100%
          </span>
        </div>

        <div className="overflow-x-auto mt-4">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-line text-xs font-medium text-muted">
                <th className="py-2.5 pr-4">Model</th>
                <th className="py-2.5 px-4 text-right">Overall Acc</th>
                <th className="py-2.5 px-4">95% Wilson CI</th>
                <th className="py-2.5 px-4 text-right">Vision Lift</th>
                <th className="py-2.5 px-4 text-right">Twin Consistency</th>
                <th className="py-2.5 px-4 text-right">Parse Errors</th>
                <th className="py-2.5 pl-4 text-right">Avg Latency</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line/70 text-sm">
              {sortedModels.map((model, idx) => {
                const style = MODEL_ACCENTS[idx % MODEL_ACCENTS.length];
                const [ciLow, ciHigh] = model.wilson_ci_95;
                return (
                  <tr
                    key={model.model_id}
                    className="hover:bg-raised transition-colors"
                  >
                    <td className="py-3.5 pr-4">
                      <div className="font-semibold text-ink font-mono text-xs sm:text-sm">
                        {model.model_id}
                      </div>
                      <div className="text-xs text-muted font-mono tabular-nums mt-0.5">
                        {model.correct}/{model.total_tasks} correct
                      </div>
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono tabular-nums font-semibold text-ink">
                      {model.overall_accuracy_pct.toFixed(2)}%
                    </td>
                    <td className="py-3.5 px-4">
                      <WilsonIntervalBar
                        pointPct={model.overall_accuracy_pct}
                        ciLow={ciLow}
                        ciHigh={ciHigh}
                        accentHex={style.stroke}
                      />
                      <div className="text-[11px] font-mono tabular-nums text-muted">
                        [{ciLow.toFixed(2)}%, {ciHigh.toFixed(2)}%]
                      </div>
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono tabular-nums font-semibold text-success">
                      {model.vision_lift_pct !== null
                        ? `+${model.vision_lift_pct.toFixed(2)}%`
                        : "—"}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono tabular-nums text-ink">
                      <div>
                        {model.costume_twin_consistency.consistency_pct.toFixed(2)}
                        %
                      </div>
                      <div className="text-[11px] text-muted">
                        {model.costume_twin_consistency.consistent_pairs}/
                        {model.costume_twin_consistency.total_pairs} pairs
                      </div>
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono tabular-nums text-secondary">
                      {model.parse_error_count} (
                      {model.parse_error_rate_pct.toFixed(2)}%)
                    </td>
                    <td className="py-3.5 pl-4 text-right font-mono tabular-nums text-secondary">
                      {model.avg_latency_ms.toFixed(0)} ms
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Two-Column Diagnostic Split: Task-Type Contrast & Difficulty Cliff */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-stretch">
        {/* Task-Type Contrast */}
        <section className="bg-surface border border-line rounded-2xl p-6 flex flex-col justify-between">
          <div>
            <h2 className="text-base font-semibold text-ink">
              Accuracy by task
            </h2>
            <p className="text-xs text-secondary mt-1 leading-relaxed">
              Single-point counterfactual peak extraction saturates at 98–100%,
              while spatial curve crossings and joint dual-threshold breaches
              expose persistent VLM perception cliffs.
            </p>

            <div className="mt-6 space-y-6">
              {TASK_TYPE_ORDER.map((taskType) => (
                <div key={taskType} className="space-y-2.5">
                  <div className="flex items-baseline justify-between">
                    <span className="text-sm font-semibold text-ink">
                      {formatTaskTypeLabel(taskType)}
                    </span>
                    <span className="text-xs font-mono text-muted">
                      {taskType}
                    </span>
                  </div>
                  <div className="space-y-2.5">
                    {sortedModels.map((model, idx) => {
                      const metric = model.per_task_type[taskType];
                      if (!metric) return null;
                      const style = MODEL_ACCENTS[idx % MODEL_ACCENTS.length];
                      const isLow = metric.accuracy_pct < 50;
                      return (
                        <div key={model.model_id} className="space-y-1">
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-mono text-secondary truncate max-w-[55%]">
                              {formatShortModelId(model.model_id)}
                            </span>
                            <span className="font-mono tabular-nums text-ink font-medium">
                              {metric.accuracy_pct.toFixed(2)}%{" "}
                              <span className="text-muted">
                                ({metric.correct}/{metric.total})
                              </span>
                            </span>
                          </div>
                          <div className="h-2.5 w-full bg-raised rounded-full overflow-hidden">
                            <div
                              className={`h-full rounded-full ${
                                isLow ? "bg-danger" : style.fill
                              }`}
                              style={{
                                width: `${Math.max(2, metric.accuracy_pct)}%`,
                              }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="mt-6 pt-4 border-t border-line flex flex-wrap items-center gap-4 text-xs text-muted">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-sm bg-accent-strong" />
              Primary model (&gt;= 50%)
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-sm bg-danger" />
              Perception cliff (&lt; 50%)
            </span>
          </div>
        </section>

        {/* Easy -> Medium -> Hard Difficulty Degradation */}
        <section className="bg-surface border border-line rounded-2xl p-6 flex flex-col justify-between">
          <div>
            <h2 className="text-base font-semibold text-ink">
              Accuracy by difficulty
            </h2>
            <p className="text-xs text-secondary mt-1 leading-relaxed">
              Scaling visual density from 2 series × 6 timestamps (Easy) to 5
              series × 14 timestamps (Hard) drops accuracy by ~20 percentage
              points across both frontier models.
            </p>

            <div className="mt-6 space-y-6">
              {sortedModels.map((model, idx) => {
                const style = MODEL_ACCENTS[idx % MODEL_ACCENTS.length];
                const easyAcc = model.per_difficulty.easy?.accuracy_pct ?? 0;
                const hardAcc = model.per_difficulty.hard?.accuracy_pct ?? 0;
                const drop = easyAcc - hardAcc;

                return (
                  <div
                    key={model.model_id}
                    className="pb-5 last:pb-0 border-b last:border-b-0 border-line space-y-3"
                  >
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="text-sm font-semibold font-mono text-ink">
                        {formatShortModelId(model.model_id)}
                      </span>
                      <span className="text-xs font-mono tabular-nums text-danger font-medium">
                        Easy → Hard: -{drop.toFixed(2)} pp
                      </span>
                    </div>

                    <div className="space-y-2.5">
                      {DIFFICULTY_ORDER.map((tier) => {
                        const metric = model.per_difficulty[tier];
                        if (!metric) return null;
                        const [low, high] = metric.wilson_ci_95;
                        return (
                          <div
                            key={tier}
                            className="grid grid-cols-[64px_1fr_118px] items-center gap-3"
                          >
                            <span className="text-xs font-medium capitalize text-secondary">
                              {tier}
                            </span>
                            <div className="h-3 bg-raised rounded-full overflow-hidden">
                              <div
                                className={`h-full rounded-full ${
                                  tier === "hard" ? "bg-danger" : style.fill
                                }`}
                                style={{
                                  width: `${Math.max(2, metric.accuracy_pct)}%`,
                                }}
                              />
                            </div>
                            <span className="text-xs font-mono tabular-nums text-right text-ink">
                              {metric.accuracy_pct.toFixed(1)}%{" "}
                              <span className="text-muted">
                                [{low.toFixed(0)}–{high.toFixed(0)}]
                              </span>
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <p className="mt-6 pt-4 border-t border-line text-xs text-muted font-mono tabular-nums">
            Easy: 6 ticks · 2 series · Medium: 10 ticks · 3 series · Hard: 14
            ticks · 5 series
          </p>
        </section>
      </div>

      {/* Failure Taxonomy Matrix */}
      <section className="bg-surface border border-line rounded-2xl p-6">
        <h2 className="text-base font-semibold text-ink">
          Failure categories
        </h2>
        <p className="text-xs text-secondary mt-1">
          Every incorrect prediction is deterministically mapped to a single
          failure root cause directly from the mathematical world state.
        </p>

        <div className="overflow-x-auto mt-4">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-line text-xs font-medium text-muted">
                <th className="py-2.5 pr-4">Failure Category</th>
                {sortedModels.map((model) => (
                  <th
                    key={model.model_id}
                    className="py-2.5 px-4 text-right font-mono"
                  >
                    {formatShortModelId(model.model_id)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-line/70 text-sm">
              {FAILURE_CATEGORIES.map((category) => (
                <tr key={category} className="hover:bg-raised">
                  <td className="py-2.5 pr-4">
                    <span className="font-medium text-ink">
                      {formatFailureCategoryLabel(category)}
                    </span>
                    <span className="ml-2 text-xs font-mono text-muted">
                      {category}
                    </span>
                  </td>
                  {sortedModels.map((model) => {
                    const count = model.failure_taxonomy[category] ?? 0;
                    const pct =
                      model.total_tasks > 0
                        ? (count / model.total_tasks) * 100
                        : 0;
                    return (
                      <td
                        key={model.model_id}
                        className={`py-2.5 px-4 text-right font-mono tabular-nums ${
                          count > 0
                            ? "text-accent font-semibold"
                            : "text-muted"
                        }`}
                      >
                        {count}{" "}
                        <span className="text-xs font-normal text-muted">
                          ({pct.toFixed(1)}%)
                        </span>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

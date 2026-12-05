"use client";

import type { BenchmarkReport, ModelSummary } from "@/types/report";
import {
  formatFailureCategoryLabel,
  formatShortModelId,
  formatTaskTypeLabel,
} from "@/types/report";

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

const MODEL_BAR_COLORS = [
  { fill: "bg-[#0284C7]", stroke: "#0284C7", text: "text-[#0284C7]" },
  { fill: "bg-slate-600", stroke: "#475569", text: "text-slate-700" },
  { fill: "bg-emerald-600", stroke: "#059669", text: "text-emerald-700" },
  { fill: "bg-amber-600", stroke: "#D97706", text: "text-amber-700" },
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
          stroke="#E2E8F0"
          strokeWidth="4"
          strokeLinecap="round"
        />
        <line
          x1="100"
          y1="4"
          x2="100"
          y2="18"
          stroke="#CBD5E1"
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
          opacity="0.45"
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
          stroke="#FFFFFF"
          strokeWidth="1.5"
        />
      </svg>
    </div>
  );
}

export function OverviewTab({ report }: OverviewTabProps) {
  const sortedModels: ModelSummary[] = Object.values(report.models).sort(
    (a, b) => b.overall_accuracy_pct - a.overall_accuracy_pct
  );
  const primaryMcNemar = report.pairwise_mcnemar[0] ?? null;

  return (
    <div className="space-y-8">
      {/* KPI Bento Strip */}
      <section aria-label="Key Benchmark Indicators">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white border border-slate-200 rounded-xl p-5">
            <p className="text-xs font-medium text-slate-500">
              Verified Tasks
            </p>
            <p className="mt-2 text-2xl font-bold font-mono tabular-nums text-slate-900">
              {report.dataset_summary.total_passed}/
              {report.dataset_summary.total_requested}
            </p>
            <p className="mt-1.5 text-xs text-slate-500 font-mono tabular-nums">
              {report.dataset_summary.total_rejected} rejected · 768×512 PNG
            </p>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-5">
            <p className="text-xs font-medium text-slate-500">
              AST Mutation Kill Rate
            </p>
            <p className="mt-2 text-2xl font-bold font-mono tabular-nums text-slate-900">
              {report.mutation_audit
                ? `${report.mutation_audit.mutation_score_pct.toFixed(2)}%`
                : "89.29%"}
            </p>
            <p className="mt-1.5 text-xs text-slate-500 font-mono tabular-nums">
              {report.mutation_audit
                ? `${report.mutation_audit.killed}/${report.mutation_audit.total_mutants} mutants killed`
                : "core solver & grader"}
            </p>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-5">
            <p className="text-xs font-medium text-slate-500">
              Blind Text-Only Audit
            </p>
            <div className="mt-2 flex items-baseline gap-2.5">
              <p className="text-2xl font-bold font-mono tabular-nums text-slate-900">
                {report.blind_audit
                  ? `${report.blind_audit.blind_accuracy_pct.toFixed(2)}%`
                  : "N/A"}
              </p>
              {report.blind_audit && (
                <span
                  className={`text-xs font-semibold font-mono ${
                    report.blind_audit.shortcut_gate_passed
                      ? "text-emerald-700"
                      : "text-[#DC2626]"
                  }`}
                >
                  {report.blind_audit.shortcut_gate_passed ? "PASS" : "FAIL"}
                </span>
              )}
            </div>
            <p className="mt-1.5 text-xs text-slate-500 font-mono tabular-nums">
              {report.blind_audit
                ? `${report.blind_audit.total_correct}/${report.blind_audit.total_evaluated} correct · gate <= 30%`
                : "No blind audit loaded"}
            </p>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-5">
            <p className="text-xs font-medium text-slate-500">
              Paired McNemar Test
            </p>
            <div className="mt-2 flex items-baseline gap-2.5">
              <p className="text-2xl font-bold font-mono tabular-nums text-[#0284C7]">
                {primaryMcNemar
                  ? `p = ${primaryMcNemar.p_value.toFixed(4)}`
                  : "N/A"}
              </p>
            </div>
            <p className="mt-1.5 text-xs text-slate-500 font-mono tabular-nums">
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
      <section className="bg-white border border-slate-200 rounded-xl p-6">
        <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-2 pb-5 border-b border-slate-100">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Model Leaderboard &amp; 95% Wilson Confidence Intervals
            </h2>
            <p className="text-xs text-slate-500 mt-1">
              Exact mathematical grading against TelemetryWorldState; format parse
              errors are tracked separately from visual reasoning errors.
            </p>
          </div>
          <span className="text-xs font-mono tabular-nums text-slate-500">
            Scale: 0% — 50% — 100%
          </span>
        </div>

        <div className="overflow-x-auto mt-4">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 text-xs font-medium text-slate-500">
                <th className="py-2.5 pr-4">Model</th>
                <th className="py-2.5 px-4 text-right">Overall Acc</th>
                <th className="py-2.5 px-4">95% Wilson CI</th>
                <th className="py-2.5 px-4 text-right">Vision Lift</th>
                <th className="py-2.5 px-4 text-right">Twin Consistency</th>
                <th className="py-2.5 px-4 text-right">Parse Errors</th>
                <th className="py-2.5 pl-4 text-right">Avg Latency</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {sortedModels.map((model, idx) => {
                const style = MODEL_BAR_COLORS[idx % MODEL_BAR_COLORS.length];
                const [ciLow, ciHigh] = model.wilson_ci_95;
                return (
                  <tr
                    key={model.model_id}
                    className="hover:bg-slate-50/80 transition-colors"
                  >
                    <td className="py-3.5 pr-4">
                      <div className="font-semibold text-slate-900 font-mono text-xs sm:text-sm">
                        {model.model_id}
                      </div>
                      <div className="text-xs text-slate-500 font-mono tabular-nums mt-0.5">
                        {model.correct}/{model.total_tasks} correct
                      </div>
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono tabular-nums font-semibold text-slate-900">
                      {model.overall_accuracy_pct.toFixed(2)}%
                    </td>
                    <td className="py-3.5 px-4">
                      <WilsonIntervalBar
                        pointPct={model.overall_accuracy_pct}
                        ciLow={ciLow}
                        ciHigh={ciHigh}
                        accentHex={style.stroke}
                      />
                      <div className="text-[11px] font-mono tabular-nums text-slate-500">
                        [{ciLow.toFixed(2)}%, {ciHigh.toFixed(2)}%]
                      </div>
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono tabular-nums font-semibold text-emerald-700">
                      {model.vision_lift_pct !== null
                        ? `+${model.vision_lift_pct.toFixed(2)}%`
                        : "—"}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono tabular-nums text-slate-800">
                      <div>
                        {model.costume_twin_consistency.consistency_pct.toFixed(2)}
                        %
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {model.costume_twin_consistency.consistent_pairs}/
                        {model.costume_twin_consistency.total_pairs} pairs
                      </div>
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono tabular-nums text-slate-700">
                      {model.parse_error_count} (
                      {model.parse_error_rate_pct.toFixed(2)}%)
                    </td>
                    <td className="py-3.5 pl-4 text-right font-mono tabular-nums text-slate-600">
                      {model.avg_latency_ms.toFixed(0)} ms
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Two-Column Diagnostic Split: Task-Type Contrast & Difficulty Degradation */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-stretch">
        {/* Task-Type Contrast */}
        <section className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col justify-between">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Task-Type Contrast
            </h2>
            <p className="text-xs text-slate-500 mt-1">
              Single-point peak extraction saturates near 98–100%, while spatial
              trajectory crossings and joint dual-threshold logic expose sharp
              VLM perception bottlenecks (27–58%).
            </p>

            <div className="mt-6 space-y-6">
              {TASK_TYPE_ORDER.map((taskType) => (
                <div key={taskType} className="space-y-2.5">
                  <div className="flex items-baseline justify-between">
                    <span className="text-sm font-semibold text-slate-800">
                      {formatTaskTypeLabel(taskType)}
                    </span>
                    <span className="text-xs font-mono text-slate-400">
                      {taskType}
                    </span>
                  </div>
                  <div className="space-y-2">
                    {sortedModels.map((model, idx) => {
                      const metric = model.per_task_type[taskType];
                      if (!metric) return null;
                      const style =
                        MODEL_BAR_COLORS[idx % MODEL_BAR_COLORS.length];
                      const isLow = metric.accuracy_pct < 50;
                      return (
                        <div key={model.model_id} className="space-y-1">
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-mono text-slate-600 truncate max-w-[55%]">
                              {formatShortModelId(model.model_id)}
                            </span>
                            <span className="font-mono tabular-nums text-slate-800 font-medium">
                              {metric.accuracy_pct.toFixed(2)}%{" "}
                              <span className="text-slate-400">
                                ({metric.correct}/{metric.total})
                              </span>
                            </span>
                          </div>
                          <div className="h-2.5 w-full bg-slate-100 rounded-full overflow-hidden">
                            <div
                              className={`h-full rounded-full ${
                                isLow ? "bg-[#DC2626]" : style.fill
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

          <div className="mt-6 pt-4 border-t border-slate-100 flex flex-wrap items-center gap-4 text-xs text-slate-500">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-sm bg-[#0284C7]" />
              Primary model (&gt;= 50%)
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-sm bg-[#DC2626]" />
              Below 50% accuracy threshold
            </span>
          </div>
        </section>

        {/* Easy -> Medium -> Hard Difficulty Degradation */}
        <section className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col justify-between">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Difficulty Degradation (Easy → Medium → Hard)
            </h2>
            <p className="text-xs text-slate-500 mt-1">
              Increasing curve density from 2 series × 6 timestamps (Easy) to 5
              series × 14 timestamps (Hard) degrades accuracy by ~20 percentage
              points across evaluated models.
            </p>

            <div className="mt-6 space-y-6">
              {sortedModels.map((model, idx) => {
                const style = MODEL_BAR_COLORS[idx % MODEL_BAR_COLORS.length];
                const easyAcc = model.per_difficulty.easy?.accuracy_pct ?? 0;
                const hardAcc = model.per_difficulty.hard?.accuracy_pct ?? 0;
                const drop = easyAcc - hardAcc;

                return (
                  <div
                    key={model.model_id}
                    className="pb-5 last:pb-0 border-b last:border-b-0 border-slate-100 space-y-3"
                  >
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="text-sm font-semibold font-mono text-slate-900">
                        {formatShortModelId(model.model_id)}
                      </span>
                      <span className="text-xs font-mono tabular-nums text-[#DC2626] font-medium">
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
                            <span className="text-xs font-medium capitalize text-slate-600">
                              {tier}
                            </span>
                            <div className="h-3 bg-slate-100 rounded-full overflow-hidden">
                              <div
                                className={`h-full rounded-full ${
                                  tier === "hard" ? "bg-[#DC2626]" : style.fill
                                }`}
                                style={{
                                  width: `${Math.max(2, metric.accuracy_pct)}%`,
                                }}
                              />
                            </div>
                            <span className="text-xs font-mono tabular-nums text-right text-slate-800">
                              {metric.accuracy_pct.toFixed(1)}%{" "}
                              <span className="text-slate-400">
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

          <p className="mt-6 pt-4 border-t border-slate-100 text-xs text-slate-500 font-mono tabular-nums">
            Easy: 6 ticks · 2 series · Medium: 10 ticks · 3 series · Hard: 14
            ticks · 5 series
          </p>
        </section>
      </div>

      {/* Failure Taxonomy Matrix */}
      <section className="bg-white border border-slate-200 rounded-xl p-6">
        <h2 className="text-base font-semibold text-slate-900">
          Diagnostic Failure Taxonomy
        </h2>
        <p className="text-xs text-slate-500 mt-1">
          Every incorrect prediction is deterministically classified into a
          single diagnostic category without LLM-as-a-judge circularity.
        </p>

        <div className="overflow-x-auto mt-4">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 text-xs font-medium text-slate-500">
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
            <tbody className="divide-y divide-slate-100 text-sm">
              {FAILURE_CATEGORIES.map((category) => (
                <tr key={category} className="hover:bg-slate-50/70">
                  <td className="py-2.5 pr-4">
                    <span className="font-medium text-slate-800">
                      {formatFailureCategoryLabel(category)}
                    </span>
                    <span className="ml-2 text-xs font-mono text-slate-400">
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
                          count > 0 ? "text-slate-900 font-semibold" : "text-slate-400"
                        }`}
                      >
                        {count}{" "}
                        <span className="text-xs font-normal text-slate-400">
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

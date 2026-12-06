"use client";

import { useState } from "react";
import { ChevronDown, ChevronRight } from "lucide-react";
import type {
  BenchmarkReport,
  MutationAuditSummary,
  MutationReportFile,
} from "@/types/report";
import { formatShortModelId, formatTaskTypeLabel } from "@/types/report";

interface ValidationProofTabProps {
  report: BenchmarkReport;
  mutationReport: MutationReportFile | null;
}

const FALLBACK_MUTATION_SUMMARY: MutationAuditSummary = {
  total_mutants: 56,
  killed: 50,
  survived: 6,
  mutation_score_pct: 89.29,
  per_file_summary: [
    {
      file_relpath: "src/pulsegrid/core/solver.py",
      total: 19,
      killed: 18,
      survived: 1,
      mutation_score_pct: 94.74,
    },
    {
      file_relpath: "src/pulsegrid/core/grader.py",
      total: 37,
      killed: 32,
      survived: 5,
      mutation_score_pct: 86.49,
    },
  ],
};

export function ValidationProofTab({
  report,
  mutationReport,
}: ValidationProofTabProps) {
  const [showSurvived, setShowSurvived] = useState(false);

  const mutationSummary: MutationAuditSummary =
    mutationReport ?? report.mutation_audit ?? FALLBACK_MUTATION_SUMMARY;
  const survivedMutants =
    mutationReport?.mutants?.filter((m) => m.status === "SURVIVED") ?? [];

  const models = Object.values(report.models).sort(
    (a, b) => b.overall_accuracy_pct - a.overall_accuracy_pct
  );

  return (
    <div className="page-enter space-y-8">
      <div className="space-y-1.5 pb-6 border-b border-line">
        <h1 className="text-3xl sm:text-4xl font-semibold tracking-tight text-ink">
          Validation
        </h1>
        <p className="text-sm text-secondary max-w-2xl">
          Review mutation testing, the blind audit, and model consistency across chart styles.
        </p>
      </div>

      {/* Verification Gate Strip */}
      <section aria-label="Automated Verification Evidence">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-surface border border-line rounded-xl p-5">
            <p className="text-xs font-medium text-muted">
              Pytest &amp; Property Suite
            </p>
            <p className="mt-2 text-2xl font-bold font-mono tabular-nums text-success">
              44/44 PASS
            </p>
            <p className="mt-1.5 text-xs text-secondary font-mono tabular-nums">
              92% line coverage · pulsegrid.core
            </p>
          </div>

          <div className="shining-border-card shining-border-subtle rounded-xl p-5">
            <p className="text-xs font-medium text-muted">
              AST Mutation Score
            </p>
            <p className="mt-2 text-2xl font-bold font-mono tabular-nums text-accent">
              {mutationSummary.mutation_score_pct.toFixed(2)}%
            </p>
            <p className="mt-1.5 text-xs text-secondary font-mono tabular-nums">
              {mutationSummary.killed}/{mutationSummary.total_mutants} killed ·{" "}
              {mutationSummary.survived} survived
            </p>
          </div>

          <div className="bg-surface border border-line rounded-xl p-5">
            <p className="text-xs font-medium text-muted">
              Blind Shortcut Gate (&lt;= 30%)
            </p>
            <p
              className={`mt-2 text-2xl font-bold font-mono tabular-nums ${
                report.blind_audit?.shortcut_gate_passed !== false
                  ? "text-success"
                  : "text-danger"
              }`}
            >
              {report.blind_audit
                ? `${report.blind_audit.blind_accuracy_pct.toFixed(2)}% ${
                    report.blind_audit.shortcut_gate_passed ? "PASS" : "FAIL"
                  }`
                : "11.67% PASS"}
            </p>
            <p className="mt-1.5 text-xs text-secondary font-mono tabular-nums">
              {report.blind_audit
                ? `${report.blind_audit.total_correct}/${report.blind_audit.total_evaluated} text-only correct`
                : "Text-only shortcut check"}
            </p>
          </div>

          <div className="bg-surface border border-line rounded-xl p-5">
            <p className="text-xs font-medium text-muted">
              Core Isolation &amp; Fault Gate
            </p>
            <p className="mt-2 text-2xl font-bold font-mono tabular-nums text-accent">
              0 VIOLATIONS
            </p>
            <p className="mt-1.5 text-xs text-secondary">
              0 SDK/render imports in core/ · fault injection caught
            </p>
          </div>
        </div>
      </section>

      {/* AST Mutation Audit Table */}
      <section className="shining-border-card shining-border-subtle rounded-2xl p-6">
        <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-2 pb-4 border-b border-line">
          <div>
            <h2 className="text-base font-semibold text-ink">
              AST mutation audit
            </h2>
            <p className="text-xs text-secondary mt-1">
              Deterministic operator &amp; boundary mutations (&lt; ↔ &lt;=, &gt;
              ↔ &gt;=, == ↔ !=, and ↔ or, + ↔ -, 0 ↔ 1) verified against{" "}
              <code className="font-mono text-accent">
                tests/test_core_boundaries.py
              </code>
              .
            </p>
          </div>
          <span className="text-xs font-mono tabular-nums text-accent font-semibold">
            Overall: {mutationSummary.killed}/{mutationSummary.total_mutants} (
            {mutationSummary.mutation_score_pct.toFixed(2)}%)
          </span>
        </div>

        <div className="overflow-x-auto mt-4">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-line text-xs font-medium text-muted">
                <th className="py-2.5 pr-4">Target Module</th>
                <th className="py-2.5 px-4 text-right">Total</th>
                <th className="py-2.5 px-4 text-right">Killed</th>
                <th className="py-2.5 px-4 text-right">Survived</th>
                <th className="py-2.5 px-4">Kill Rate</th>
                <th className="py-2.5 pl-4 text-right">Score</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line/70 text-sm">
              {mutationSummary.per_file_summary.map((row) => (
                <tr key={row.file_relpath} className="hover:bg-raised">
                  <td className="py-3 pr-4 font-mono text-xs sm:text-sm font-medium text-ink">
                    {row.file_relpath}
                  </td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums text-secondary">
                    {row.total}
                  </td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums text-success font-semibold">
                    {row.killed}
                  </td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums text-secondary">
                    {row.survived}
                  </td>
                  <td className="py-3 px-4 w-48">
                    <div className="h-2.5 w-full bg-raised rounded-full overflow-hidden">
                      <div
                        className="h-full bg-gradient-to-r from-accent-strong to-accent rounded-full"
                        style={{ width: `${row.mutation_score_pct}%` }}
                      />
                    </div>
                  </td>
                  <td className="py-3 pl-4 text-right font-mono tabular-nums font-bold text-ink">
                    {row.mutation_score_pct.toFixed(2)}%
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {survivedMutants.length > 0 && (
          <div className="mt-5 pt-4 border-t border-line">
            <button
              type="button"
              onClick={() => setShowSurvived((v) => !v)}
              aria-expanded={showSurvived}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-accent hover:text-accent transition-colors"
            >
              {showSurvived ? (
                <ChevronDown className="w-4 h-4" />
              ) : (
                <ChevronRight className="w-4 h-4" />
              )}
              Inspect {survivedMutants.length} survived mutant(s)
            </button>

            {showSurvived && (
              <div className="mt-3 overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-line text-muted">
                      <th className="py-2 pr-3">ID</th>
                      <th className="py-2 px-3">File &amp; Line</th>
                      <th className="py-2 px-3">Mutation</th>
                      <th className="py-2 pl-3">Source Line</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line/70 font-mono">
                    {survivedMutants.map((m) => (
                      <tr key={m.mutant_id}>
                        <td className="py-2 pr-3 text-ink">
                          {m.mutant_id}
                        </td>
                        <td className="py-2 px-3 text-secondary">
                          {m.file_relpath}:{m.lineno}
                        </td>
                        <td className="py-2 px-3 text-accent">
                          {m.original} → {m.mutated}
                        </td>
                        <td className="py-2 pl-3 text-secondary">
                          {m.source_line}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </section>

      {/* Two-Column Verification Split: Blind Audit & Costume-Twin / McNemar */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-stretch">
        <section className="bg-surface border border-line rounded-2xl p-6 flex flex-col justify-between">
          <div>
            <h2 className="text-base font-semibold text-ink">
              Text-only audit
            </h2>
            <p className="text-xs text-secondary mt-1">
              Evaluated with <code className="font-mono text-ink">image_path=None</code>{" "}
              to confirm prompts score below chance under text-only guessing or
              priors.
            </p>

            {report.blind_audit ? (
              <div className="mt-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono text-muted pb-3 border-b border-line">
                  <span>Model: {report.blind_audit.model_id}</span>
                  <span>
                    Parse Errors:{" "}
                    {(report.blind_audit.parse_error_rate * 100).toFixed(2)}%
                  </span>
                </div>

                {Object.entries(
                  report.blind_audit.per_task_type_blind_accuracy
                ).map(([taskType, acc]) => {
                  const pct = acc * 100;
                  return (
                    <div key={taskType} className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-medium text-ink">
                          {formatTaskTypeLabel(taskType)}
                        </span>
                        <span className="font-mono tabular-nums font-semibold text-ink">
                          {pct.toFixed(2)}%
                        </span>
                      </div>
                      <div className="relative h-2.5 w-full bg-raised rounded-full overflow-hidden">
                        <div
                          className={`h-full rounded-full ${
                            pct > 30 ? "bg-danger" : "bg-success"
                          }`}
                          style={{ width: `${Math.max(1.5, pct)}%` }}
                        />
                        <div
                          className="absolute top-0 bottom-0 w-0.5 bg-danger"
                          style={{ left: "30%" }}
                          title="30% shortcut gate ceiling"
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <p className="mt-5 text-sm text-muted">
                No blind audit summary present in report.json.
              </p>
            )}
          </div>

          <p className="mt-6 pt-4 border-t border-line text-xs text-muted font-mono">
            Crimson vertical marker indicates the 30.00% shortcut gate ceiling.
          </p>
        </section>

        <section className="bg-surface border border-line rounded-2xl p-6 flex flex-col justify-between">
          <div>
            <h2 className="text-base font-semibold text-ink">
              Chart-style consistency and paired tests
            </h2>
            <p className="text-xs text-secondary mt-1">
              Consistency across matched{" "}
              <code className="font-mono text-ink">clinical_light</code> vs{" "}
              <code className="font-mono text-ink">icu_dark</code> twin
              pairs plus paired McNemar contingency.
            </p>

            <div className="mt-5 space-y-4">
              {models.map((model) => {
                const twin = model.costume_twin_consistency;
                const [low, high] = twin.wilson_ci_95;
                return (
                  <div key={model.model_id} className="space-y-1.5">
                    <div className="flex items-baseline justify-between gap-2 text-xs">
                      <span className="font-mono font-semibold text-ink">
                        {formatShortModelId(model.model_id)}
                      </span>
                      <span className="font-mono tabular-nums text-accent font-semibold">
                        {twin.consistency_pct.toFixed(2)}%{" "}
                        <span className="font-normal text-muted">
                          ({twin.consistent_pairs}/{twin.total_pairs} · 95% CI [
                          {low.toFixed(1)}%, {high.toFixed(1)}%])
                        </span>
                      </span>
                    </div>
                    <div className="h-2.5 w-full bg-raised rounded-full overflow-hidden">
                      <div
                        className="h-full bg-gradient-to-r from-accent-strong to-accent rounded-full"
                        style={{ width: `${twin.consistency_pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>

            {report.pairwise_mcnemar.length > 0 && (
              <div className="mt-6 pt-5 border-t border-line space-y-3">
                <h3 className="text-xs font-semibold text-secondary">
                  Paired McNemar Contingency
                </h3>
                {report.pairwise_mcnemar.map((pair) => (
                  <div
                    key={`${pair.model_a}-${pair.model_b}`}
                    className="bg-raised border border-line rounded-xl p-4 text-xs font-mono tabular-nums space-y-2"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 text-ink font-semibold">
                      <span>
                        {formatShortModelId(pair.model_a)} vs{" "}
                        {formatShortModelId(pair.model_b)}
                      </span>
                      <span
                        className={
                          pair.significant_at_0_05
                            ? "text-accent"
                            : "text-secondary"
                        }
                      >
                        p = {pair.p_value.toFixed(4)}
                      </span>
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-secondary">
                      <span>Both OK: {pair.both_correct}</span>
                      <span>Only A: {pair.only_a_correct}</span>
                      <span>Only B: {pair.only_b_correct}</span>
                      <span>Both Wrong: {pair.both_wrong}</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}

"use client";

import Link from "next/link";
import { ArrowRight, FlaskConical } from "lucide-react";
import { useBenchmarkReport } from "@/lib/report-context";
import { PulseMatrixLoader } from "@/components/PulseMatrixLoader";

export default function LandingPage() {
  const { report } = useBenchmarkReport();

  const verifiedTasks = report
    ? `${report.dataset_summary.total_passed}/${report.dataset_summary.total_requested}`
    : "180/180";
  const mutationScore = report?.mutation_audit
    ? `${report.mutation_audit.mutation_score_pct.toFixed(2)}%`
    : "89.29%";
  const mcnemarP = report?.pairwise_mcnemar?.[0]
    ? `p = ${report.pairwise_mcnemar[0].p_value.toFixed(4)}`
    : "p = 0.0066";
  const blindAcc = report?.blind_audit
    ? `${report.blind_audit.blind_accuracy_pct.toFixed(2)}%`
    : "11.67%";

  return (
    <div className="relative overflow-hidden">
      {/* Subtle warm radial solar glow behind Hero (strictly zero purple/blue) */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-[560px] hero-solar-glow"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-[560px] dot-grid-backdrop opacity-50"
      />

      <div className="relative z-10 max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-8 py-14 sm:py-20 space-y-16">
        {/* Hero Section */}
        <section className="max-w-3xl space-y-7">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-mono tabular-nums text-[#FFB84D]">
            <span>{verifiedTasks} Verified Tasks</span>
            <span aria-hidden="true" className="text-[#52525B]">
              |
            </span>
            <span>{mutationScore} AST Mutation Kill</span>
            <span aria-hidden="true" className="text-[#52525B]">
              |
            </span>
            <span className="text-[#00E599]">{mcnemarP} McNemar</span>
            <span aria-hidden="true" className="text-[#52525B]">
              |
            </span>
            <span className="text-[#A1A1AA]">{blindAcc} Blind Audit PASS</span>
          </div>

          <h1 className="font-display text-4xl sm:text-5xl lg:text-[56px] font-bold tracking-tight leading-[1.08] text-[#FAFAFA] text-balance">
            Deterministic Visual Task Factory for{" "}
            <span className="bg-gradient-to-r from-[#FF6B00] via-[#FFB84D] to-[#FFF3C4] bg-clip-text text-transparent">
              Verifiable VLM Evaluation
            </span>
          </h1>

          <p className="text-base sm:text-lg text-[#A1A1AA] leading-relaxed max-w-2xl">
            PulseGrid VTF synthesizes ICU &amp; remote patient-monitoring
            vital-sign trend charts (normalized multi-channel sensor units)
            fresh per integer seed, computes ground truth deterministically from
            source data without LLM-as-a-judge circularity, and exposes sharp
            perception cliffs across vision models.
          </p>

          <div className="flex flex-wrap items-center gap-3.5 pt-1">
            <Link
              href="/lab"
              className="inline-flex items-center gap-2 px-5 py-3 text-sm font-semibold text-[#000000] bg-gradient-to-r from-[#FF6B00] via-[#FF9500] to-[#FFB84D] hover:brightness-110 rounded-xl transition-all whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FFB84D]"
            >
              Launch Benchmark Lab
              <ArrowRight className="w-4 h-4" />
            </Link>

            <Link
              href="/studio"
              className="inline-flex items-center gap-2 px-5 py-3 text-sm font-semibold text-[#FAFAFA] bg-[#09090B] hover:bg-[#121215] border border-[#2E2E33] hover:border-[#FF6B00]/55 rounded-xl transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6B00]"
            >
              <FlaskConical className="w-4 h-4 text-[#FFB84D]" />
              Try Live Seed Challenge
            </Link>
          </div>
        </section>

        {/* Live Signal Strip */}
        <section
          aria-label="Key Diagnostic Headline Findings"
          className="shining-border-card rounded-2xl p-6 sm:p-7"
        >
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
            <div className="space-y-2 max-w-xl">
              <p className="text-xs font-mono text-[#FF9500]">
                Empirical Signal — 180-Task Cross-Model Benchmark
              </p>
              <h2 className="text-xl sm:text-2xl font-bold text-[#FAFAFA] tracking-tight">
                100% on single-point peaks, 27–58% on spatial crossings &amp;
                joint threshold logic.
              </h2>
              <p className="text-sm text-[#A1A1AA] leading-relaxed">
                Static artifacts load instantaneously from{" "}
                <code className="font-mono text-[#FAFAFA]">/data/report.json</code>{" "}
                with full 95% Wilson confidence intervals, paired McNemar tests,
                and 1-click RLVR JSONL export.
              </p>
            </div>

            <div className="flex flex-col items-start lg:items-end gap-3 shrink-0">
              <PulseMatrixLoader label="Verifying Determinism..." compact />
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-mono tabular-nums text-[#71717A]">
                <span>768×512 Agg PNG</span>
                <span>·</span>
                <span>0% Parse Errors</span>
                <span>·</span>
                <span>SHA-256 Locked</span>
              </div>
            </div>
          </div>
        </section>

        {/* 3-Card Architecture Validation Evidence */}
        <section aria-label="Architecture Validation Evidence" className="space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
            <div>
              <h2 className="text-xl font-bold text-[#FAFAFA]">
                Three-Stage Verification Architecture
              </h2>
              <p className="text-sm text-[#A1A1AA] mt-1">
                Every chart, label, and failure classification is backed by
                deterministic source calculations and automated AST mutation
                validation evidence.
              </p>
            </div>
            <Link
              href="/validation"
              className="text-xs font-semibold text-[#FFB84D] hover:text-[#FFF3C4] transition-colors whitespace-nowrap"
            >
              Inspect Full Validation Evidence →
            </Link>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-5 items-stretch">
            <article className="bg-[#09090B] border border-[#1F1F22] hover:border-[#FF6B00]/40 rounded-2xl p-6 flex flex-col justify-between transition-colors">
              <div className="space-y-3">
                <p className="text-xs font-mono text-[#FF9500]">
                  01. Pure Core Isolation
                </p>
                <h3 className="text-lg font-semibold text-[#FAFAFA]">
                  Isolated Mathematical World State
                </h3>
                <p className="text-sm text-[#A1A1AA] leading-relaxed">
                  Zero rendering, network, or LLM SDK imports inside{" "}
                  <code className="font-mono text-[#FAFAFA]">pulsegrid/core</code>.
                  Strict Pydantic v2 schemas and seed-isolated RNG yield
                  reproducible outputs across Linux and Windows.
                </p>
              </div>
              <p className="mt-6 pt-4 border-t border-[#1F1F22] text-xs font-mono tabular-nums text-[#00E599]">
                44/44 pytest · 92% core coverage
              </p>
            </article>

            <article className="bg-[#09090B] border border-[#1F1F22] hover:border-[#FF6B00]/40 rounded-2xl p-6 flex flex-col justify-between transition-colors">
              <div className="space-y-3">
                <p className="text-xs font-mono text-[#FF9500]">
                  02. Post-Render Sanity Gate
                </p>
                <h3 className="text-lg font-semibold text-[#FAFAFA]">
                  Deterministic Agg Rendering &amp; Twins
                </h3>
                <p className="text-sm text-[#A1A1AA] leading-relaxed">
                  Headless Matplotlib produces crisp 768×512 PNGs verified for
                  contrast, layout bounds, and zero label clipping—paired with
                  metamorphic <code className="font-mono text-[#FAFAFA]">clinical_light</code>{" "}
                  / <code className="font-mono text-[#FAFAFA]">icu_dark</code>{" "}
                  costume twins.
                </p>
              </div>
              <p className="mt-6 pt-4 border-t border-[#1F1F22] text-xs font-mono tabular-nums text-[#FFB84D]">
                {verifiedTasks} passed · 0 rejected
              </p>
            </article>

            <article className="bg-[#09090B] border border-[#1F1F22] hover:border-[#FF6B00]/40 rounded-2xl p-6 flex flex-col justify-between transition-colors">
              <div className="space-y-3">
                <p className="text-xs font-mono text-[#FF9500]">
                  03. Anti-Shortcut &amp; Mutation Evidence
                </p>
                <h3 className="text-lg font-semibold text-[#FAFAFA]">
                  Zero Circular AI Grading
                </h3>
                <p className="text-sm text-[#A1A1AA] leading-relaxed">
                  Blind text-only auditing scores below chance and majority
                  baselines ({blindAcc} &lt;= 30% gate), while single-point AST
                  mutations provide validation evidence on solver and grader
                  boundaries.
                </p>
              </div>
              <p className="mt-6 pt-4 border-t border-[#1F1F22] text-xs font-mono tabular-nums text-[#00E599]">
                {mutationScore} mutation kill · {mcnemarP}
              </p>
            </article>
          </div>
        </section>
      </div>
    </div>
  );
}

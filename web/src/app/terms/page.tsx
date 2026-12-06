import Link from "next/link";

export default function TermsPage() {
  return (
    <div className="max-w-[900px] mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-14 space-y-8">
      <header className="space-y-2 pb-6 border-b border-line">
        <p className="text-xs font-mono text-accent">
          Terms of Use &amp; Dataset Integrity
        </p>
        <h1 className="text-3xl font-bold tracking-tight text-ink">
          SHA-256 Reproducibility &amp; Benchmark Terms
        </h1>
        <p className="text-sm text-secondary">
          Last updated: December 2026 · PulseGrid VTF Open Evaluation Suite.
        </p>
      </header>

      <div className="space-y-6">
        <section className="bg-surface border border-line rounded-2xl p-6 space-y-2.5">
          <h2 className="text-base font-semibold text-ink">
            1. SHA-256 Cryptographic Dataset Integrity
          </h2>
          <p className="text-sm text-secondary leading-relaxed">
            Every task synthesized by PulseGrid VTF publishes both a canonical{" "}
            <code className="font-mono text-ink">world_state_sha256</code>{" "}
            digest and a rendered{" "}
            <code className="font-mono text-ink">image_sha256</code>{" "}
            digest (768×512 Agg PNG with pinned DejaVu Sans typography). Any
            researcher reproducing a task with the same seed, difficulty, task
            type, and theme can independently verify bit-level chart and ground
            truth equivalence.
          </p>
        </section>

        <section className="bg-surface border border-line rounded-2xl p-6 space-y-2.5">
          <h2 className="text-base font-semibold text-ink">
            2. Research &amp; RLVR Training Pack Usage
          </h2>
          <p className="text-sm text-secondary leading-relaxed">
            Benchmark reports, synthetic PNG charts, and exported RLVR JSONL
            packs may be used for vision-language model evaluation, academic
            reproducibility, and post-training verification research. Outputs
            are provided strictly for research and diagnostic engineering—never
            for live clinical diagnosis or bedside patient monitoring.
          </p>
        </section>

        <section className="bg-surface border border-line rounded-2xl p-6 space-y-2.5">
          <h2 className="text-base font-semibold text-ink">
            3. Live Generator API Fair Use
          </h2>
          <p className="text-sm text-secondary leading-relaxed">
            The interactive{" "}
            <code className="font-mono text-ink">POST /api/generate</code>{" "}
            endpoint operates on a free-tier Render instance and may experience
            brief cold starts. Automated bulk dataset synthesis should be run
            locally via the open-source Python CLI (
            <code className="font-mono text-accent">uv run vtf generate</code>
            ). See our{" "}
            <Link
              href="/privacy"
              className="text-accent hover:text-accent underline"
            >
              Privacy &amp; Security Policy
            </Link>{" "}
            for workspace storage details.
          </p>
        </section>
      </div>
    </div>
  );
}

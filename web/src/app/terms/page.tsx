import Link from "next/link";

export default function TermsPage() {
  return (
    <div className="max-w-[900px] mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-14 space-y-8">
      <header className="space-y-2 pb-6 border-b border-[#1F1F22]">
        <p className="text-xs font-mono text-[#FF9500]">
          Terms of Use &amp; Dataset Integrity
        </p>
        <h1 className="text-3xl font-bold tracking-tight text-[#FAFAFA]">
          SHA-256 Reproducibility &amp; Benchmark Terms
        </h1>
        <p className="text-sm text-[#A1A1AA]">
          Last updated: December 2026 · PulseGrid VTF Open Evaluation Suite.
        </p>
      </header>

      <div className="space-y-6">
        <section className="bg-[#09090B] border border-[#1F1F22] rounded-2xl p-6 space-y-2.5">
          <h2 className="text-base font-semibold text-[#FAFAFA]">
            1. SHA-256 Cryptographic Dataset Integrity
          </h2>
          <p className="text-sm text-[#A1A1AA] leading-relaxed">
            Every task synthesized by PulseGrid VTF publishes both a canonical{" "}
            <code className="font-mono text-[#FAFAFA]">world_state_sha256</code>{" "}
            digest and a rendered{" "}
            <code className="font-mono text-[#FAFAFA]">image_sha256</code>{" "}
            digest (768×512 Agg PNG with pinned DejaVu Sans typography). Any
            researcher reproducing a task with the same seed, difficulty, task
            type, and theme can independently verify bit-level chart and ground
            truth equivalence.
          </p>
        </section>

        <section className="bg-[#09090B] border border-[#1F1F22] rounded-2xl p-6 space-y-2.5">
          <h2 className="text-base font-semibold text-[#FAFAFA]">
            2. Research &amp; RLVR Training Pack Usage
          </h2>
          <p className="text-sm text-[#A1A1AA] leading-relaxed">
            Benchmark reports, synthetic PNG charts, and exported RLVR JSONL
            packs may be used for vision-language model evaluation, academic
            reproducibility, and post-training verification research. Outputs
            are provided strictly for research and diagnostic engineering—never
            for live clinical diagnosis or bedside patient monitoring.
          </p>
        </section>

        <section className="bg-[#09090B] border border-[#1F1F22] rounded-2xl p-6 space-y-2.5">
          <h2 className="text-base font-semibold text-[#FAFAFA]">
            3. Live Generator API Fair Use
          </h2>
          <p className="text-sm text-[#A1A1AA] leading-relaxed">
            The interactive{" "}
            <code className="font-mono text-[#FAFAFA]">POST /api/generate</code>{" "}
            endpoint operates on a free-tier Render instance and may experience
            brief cold starts. Automated bulk dataset synthesis should be run
            locally via the open-source Python CLI (
            <code className="font-mono text-[#FFB84D]">uv run vtf generate</code>
            ). See our{" "}
            <Link
              href="/privacy"
              className="text-[#FFB84D] hover:text-[#FFF3C4] underline"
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

import Link from "next/link";

export default function PrivacyPage() {
  return (
    <div className="max-w-[900px] mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-14 space-y-8">
      <header className="space-y-2 pb-6 border-b border-[#1F1F22]">
        <p className="text-xs font-mono text-[#FF9500]">
          Privacy Policy &amp; Security Architecture
        </p>
        <h1 className="text-3xl font-bold tracking-tight text-[#FAFAFA]">
          Synthetic Zero-PII Telemetry &amp; RLS Isolation
        </h1>
        <p className="text-sm text-[#A1A1AA]">
          Last updated: December 2026 · Applies to PulseGrid VTF Web Studio and
          Live Generator API.
        </p>
      </header>

      <div className="space-y-6">
        <section className="bg-[#09090B] border border-[#1F1F22] rounded-2xl p-6 space-y-2.5">
          <h2 className="text-base font-semibold text-[#FAFAFA]">
            1. 100% Synthetic, Zero-PII Dataset Guarantee
          </h2>
          <p className="text-sm text-[#A1A1AA] leading-relaxed">
            Every telemetry chart, sensor label, timestamp, and threshold inside
            PulseGrid VTF is synthetically generated from deterministic integer
            seeds using isolated pseudo-random number generators. No real
            patient vitals, clinical records, proprietary industrial telemetry,
            or personally identifiable information (PII) ever exist in the
            dataset or evaluation artifacts.
          </p>
        </section>

        <section className="bg-[#09090B] border border-[#1F1F22] rounded-2xl p-6 space-y-2.5">
          <h2 className="text-base font-semibold text-[#FAFAFA]">
            2. Supabase Row-Level Security (RLS) Account Isolation
          </h2>
          <p className="text-sm text-[#A1A1AA] leading-relaxed">
            Authentication via Email/Password or Google OAuth is optional and
            used exclusively to persist your private saved seeds and RLVR export
            logs on <code className="font-mono text-[#FAFAFA]">/workspace</code>.
            Every database row in{" "}
            <code className="font-mono text-[#FAFAFA]">
              pulsegrid_saved_runs
            </code>{" "}
            is protected by PostgreSQL Row-Level Security policies enforcing{" "}
            <code className="font-mono text-[#FFB84D]">
              auth.uid() = user_id
            </code>{" "}
            for SELECT, INSERT, and DELETE operations.
          </p>
        </section>

        <section className="bg-[#09090B] border border-[#1F1F22] rounded-2xl p-6 space-y-2.5">
          <h2 className="text-base font-semibold text-[#FAFAFA]">
            3. Static-First Browsing &amp; Minimal Data Retention
          </h2>
          <p className="text-sm text-[#A1A1AA] leading-relaxed">
            Public benchmark exploration (<code className="font-mono text-[#FAFAFA]">/</code>,{" "}
            <code className="font-mono text-[#FAFAFA]">/lab</code>,{" "}
            <code className="font-mono text-[#FAFAFA]">/gallery</code>,{" "}
            <code className="font-mono text-[#FAFAFA]">/validation</code>) loads
            static JSON and PNG artifacts directly from Vercel without setting
            tracking cookies or sharing data with third-party advertisers. You
            can delete individual saved runs at any time from{" "}
            <Link
              href="/workspace"
              className="text-[#FFB84D] hover:text-[#FFF3C4] underline"
            >
              My Saved Runs
            </Link>
            .
          </p>
        </section>
      </div>
    </div>
  );
}

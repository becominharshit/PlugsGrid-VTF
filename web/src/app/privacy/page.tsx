import Link from "next/link";

export default function PrivacyPage() {
  return (
    <div className="max-w-[900px] mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-14 space-y-8">
      <header className="space-y-2 pb-6 border-b border-line">
        <p className="text-xs font-mono text-accent">
          Privacy Policy &amp; Security Architecture
        </p>
        <h1 className="text-3xl font-bold tracking-tight text-ink">
          Synthetic Zero-PII Telemetry &amp; RLS Isolation
        </h1>
        <p className="text-sm text-secondary">
          Last updated: December 2026 · Applies to PulseGrid VTF Web Studio and
          Live Generator API.
        </p>
      </header>

      <div className="space-y-6">
        <section className="bg-surface border border-line rounded-2xl p-6 space-y-2.5">
          <h2 className="text-base font-semibold text-ink">
            1. Synthetic, Zero-PII ICU Vital-Sign Dataset
          </h2>
          <p className="text-sm text-secondary leading-relaxed">
            Every vital-sign trend chart (normalized sensor units), channel
            label, timestamp, and threshold inside PulseGrid VTF is
            synthetically generated fresh per integer seed using isolated
            pseudo-random number generators. No real patient vitals, clinical
            records, or personally identifiable information (PII) ever exist in
            the dataset or evaluation artifacts.
          </p>
        </section>

        <section className="bg-surface border border-line rounded-2xl p-6 space-y-2.5">
          <h2 className="text-base font-semibold text-ink">
            2. Supabase Row-Level Security (RLS) Account Isolation
          </h2>
          <p className="text-sm text-secondary leading-relaxed">
            Authentication via Email/Password or Google OAuth is optional and
            used exclusively to persist your private saved seeds and RLVR export
            logs on <code className="font-mono text-ink">/workspace</code>.
            Every database row in{" "}
            <code className="font-mono text-ink">saved_seeds</code>{" "}
            is protected by PostgreSQL Row-Level Security policies enforcing{" "}
            <code className="font-mono text-accent">
              auth.uid() = user_id
            </code>{" "}
            for SELECT, INSERT, and DELETE operations.
          </p>
        </section>

        <section className="bg-surface border border-line rounded-2xl p-6 space-y-2.5">
          <h2 className="text-base font-semibold text-ink">
            3. Static-First Browsing &amp; Minimal Data Retention
          </h2>
          <p className="text-sm text-secondary leading-relaxed">
            Public benchmark exploration (<code className="font-mono text-ink">/</code>,{" "}
            <code className="font-mono text-ink">/lab</code>,{" "}
            <code className="font-mono text-ink">/gallery</code>,{" "}
            <code className="font-mono text-ink">/validation</code>) loads
            static JSON and PNG artifacts directly from Vercel without setting
            tracking cookies or sharing data with third-party advertisers. You
            can delete individual saved runs at any time from{" "}
            <Link
              href="/workspace"
              className="text-accent hover:text-accent underline"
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

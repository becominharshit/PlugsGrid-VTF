import Image from "next/image";
import Link from "next/link";
import { Activity, ArrowRight, ArrowUpRight, FlaskConical, Images, ShieldCheck } from "lucide-react";
import { PixelWave } from "@/components/PixelWave";
import type { BenchmarkReport } from "@/types/report";
import report from "../../public/data/report.json";

const sampleSeed = 2030;
const sampleHref = `/studio?seed=${sampleSeed}&task_type=curve_crossings&difficulty=easy&theme=icu_dark`;
const {
  blind_audit: blindAudit,
  mutation_audit: mutationAudit,
}: Pick<BenchmarkReport, "blind_audit" | "mutation_audit"> = report;

const benchmarkStats = [
  { label: "Verified chart tasks", value: report.dataset_summary.total_passed },
  { label: "Vision models", value: Object.keys(report.models).length },
  { label: "Text-only accuracy", value: blindAudit ? `${blindAudit.blind_accuracy_pct.toFixed(2)}%` : "—" },
  { label: "Mutation score", value: mutationAudit ? `${mutationAudit.mutation_score_pct.toFixed(2)}%` : "—" },
];

const benchmarkLinks = [
  {
    href: "/lab",
    title: "Benchmark Lab",
    description: "Compare model accuracy by task and difficulty.",
    icon: Activity,
  },
  {
    href: "/gallery",
    title: "Failure Gallery",
    description: "See which charts models misread and what they answered.",
    icon: Images,
  },
  {
    href: "/validation",
    title: "Validation",
    description: "Inspect the audits and tests used to verify the benchmark.",
    icon: ShieldCheck,
  },
];

export default function LandingPage() {
  return (
    <div className="home-stage">
      <div className="hero-atmosphere" aria-hidden="true" />
      <div className="home-content mx-auto w-full max-w-[1280px] px-5 sm:px-8 xl:px-12">
        <section className="home-hero page-enter">
          <div className="min-w-0">
            <p className="home-kicker">
              <span aria-hidden="true" />
              Synthetic ICU telemetry
            </p>
            <h1 className="home-title">
              Can vision models <span>read ICU charts?</span>
            </h1>
            <p className="home-description">
              Generate reproducible charts and compare model answers with ground truth.
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-3">
              <Link href="/studio" className="primary-action inline-flex min-h-11 items-center gap-2.5 rounded-lg px-4 text-sm font-semibold">
                <FlaskConical size={16} aria-hidden="true" />
                Open Studio
              </Link>
              <Link href="/lab" className="secondary-action inline-flex min-h-11 items-center gap-2.5 rounded-lg px-4 text-sm font-medium">
                View results
                <ArrowRight size={16} aria-hidden="true" />
              </Link>
            </div>
          </div>

          <figure className="sample-panel shining-border-card min-w-0 rounded-2xl">
            <figcaption className="flex items-center justify-between gap-3 border-b border-line px-4 py-4 sm:px-5">
              <div className="flex min-w-0 items-center gap-3">
                <span aria-hidden="true" className="sample-icon"><Activity size={17} /></span>
                <div>
                  <p className="text-sm font-semibold">Curve crossings</p>
                  <p className="mt-0.5 text-xs text-muted">Example chart</p>
                </div>
              </div>
              <span className="shrink-0 rounded-md border border-line px-2 py-1 font-mono text-[11px] text-secondary">
                Seed {sampleSeed}
              </span>
            </figcaption>
            <Image
              src={`/images/pg_curve_crossings_easy_${sampleSeed}__costume.png`}
              alt="Sample chart showing the readings from two sensors over six timestamps."
              width={768}
              height={512}
              sizes="(min-width: 1280px) 520px, (min-width: 760px) 43vw, 94vw"
              className="sample-image h-auto w-full"
              priority
            />
            <div className="relative z-10 flex flex-wrap items-center justify-between gap-2 border-t border-line px-4 pb-5 pt-3 text-xs sm:px-5">
              <span className="text-muted">Easy <span aria-hidden="true">·</span> ICU Dark</span>
              <Link href={sampleHref} className="inline-flex items-center gap-1.5 font-medium text-accent hover:text-white">
                Try this seed <ArrowUpRight size={14} aria-hidden="true" />
              </Link>
            </div>
            <PixelWave intro className="sample-wave" />
          </figure>
        </section>

        <section aria-label="Benchmark at a glance" className="home-stats">
          <dl className="grid grid-cols-2 sm:grid-cols-4">
            {benchmarkStats.map(({ label, value }) => (
              <div key={label} className="home-stat">
                <dt className="text-xs font-medium text-secondary sm:text-sm">{label}</dt>
                <dd className="text-[clamp(1.65rem,3vw,2.25rem)] font-medium leading-none tracking-tight tabular-nums">
                  {value}
                </dd>
              </div>
            ))}
          </dl>
        </section>

        <section aria-labelledby="explore-heading" className="home-explore">
          <h2 id="explore-heading" className="mb-4 text-xl font-semibold tracking-tight">
            Explore the benchmark
          </h2>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            {benchmarkLinks.map(({ href, title, description, icon: Icon }) => (
              <Link key={href} href={href} className="home-link shining-border-card shining-border-subtle rounded-xl p-4 sm:p-5">
                <span className="flex items-center justify-between gap-3">
                  <span className="sample-icon"><Icon size={17} aria-hidden="true" /></span>
                  <ArrowUpRight size={16} className="home-link-arrow" aria-hidden="true" />
                </span>
                <span className="mt-4 block text-sm font-semibold">{title}</span>
                <span className="mt-1.5 block text-[13px] leading-relaxed text-secondary">{description}</span>
              </Link>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}

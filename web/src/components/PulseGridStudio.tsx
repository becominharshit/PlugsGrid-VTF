"use client";

import { useEffect, useState } from "react";
import { AlertTriangle, RefreshCw } from "lucide-react";
import type { BenchmarkReport, MutationReportFile } from "@/types/report";
import { OverviewTab } from "@/components/OverviewTab";
import { FailureGalleryTab } from "@/components/FailureGalleryTab";
import { ValidationProofTab } from "@/components/ValidationProofTab";
import { LiveSeedStudioTab } from "@/components/LiveSeedStudioTab";

type StudioTabId = "overview" | "gallery" | "validation" | "studio";

const STUDIO_TABS: ReadonlyArray<{ id: StudioTabId; label: string }> = [
  { id: "overview", label: "Benchmark Overview" },
  { id: "gallery", label: "Failure Gallery" },
  { id: "validation", label: "Validation & Proof" },
  { id: "studio", label: "Live Seed Studio" },
];

export function PulseGridStudio() {
  const [activeTab, setActiveTab] = useState<StudioTabId>("overview");
  const [report, setReport] = useState<BenchmarkReport | null>(null);
  const [mutationReport, setMutationReport] =
    useState<MutationReportFile | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState<number>(0);

  useEffect(() => {
    let cancelled = false;

    async function loadStaticArtifacts() {
      setLoading(true);
      setLoadError(null);

      try {
        const reportRes = await fetch("/data/report.json", {
          cache: "no-store",
        });
        if (!reportRes.ok) {
          throw new Error(
            `Static report /data/report.json returned HTTP ${reportRes.status}. Run scripts/sync_web_assets.py first.`
          );
        }
        const reportJson = (await reportRes.json()) as BenchmarkReport;

        let mutationJson: MutationReportFile | null = null;
        try {
          const mutRes = await fetch("/data/mutation_report.json", {
            cache: "no-store",
          });
          if (mutRes.ok) {
            mutationJson = (await mutRes.json()) as MutationReportFile;
          }
        } catch {
          mutationJson = null;
        }

        if (!cancelled) {
          setReport(reportJson);
          setMutationReport(mutationJson);
        }
      } catch (err) {
        if (!cancelled) {
          setLoadError(
            err instanceof Error
              ? err.message
              : "Failed to load static benchmark data."
          );
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    loadStaticArtifacts();
    return () => {
      cancelled = true;
    };
  }, [reloadTick]);

  return (
    <div className="min-h-screen flex flex-col bg-[#F8FAFC] text-[#0F172A]">
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-slate-200">
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8">
          <div className="h-16 flex items-center justify-between gap-6">
            <h1 className="text-base sm:text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap truncate">
              PulseGrid VTF — Visual Task Factory &amp; VLM Diagnostic Lab
            </h1>

            <nav
              aria-label="Diagnostic Lab Sections"
              className="hidden md:flex items-center gap-1 p-1 bg-slate-100 rounded-lg shrink-0"
            >
              {STUDIO_TABS.map((tab) => {
                const isActive = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveTab(tab.id)}
                    aria-current={isActive ? "page" : undefined}
                    className={`px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-600 ${
                      isActive
                        ? "bg-white text-slate-900 shadow-sm"
                        : "text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </nav>
          </div>

          <nav
            aria-label="Mobile Diagnostic Lab Sections"
            className="md:hidden pb-3 flex items-center gap-1.5 overflow-x-auto"
          >
            {STUDIO_TABS.map((tab) => {
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  aria-current={isActive ? "page" : undefined}
                  className={`px-3 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    isActive
                      ? "bg-sky-600 text-white"
                      : "bg-slate-100 text-slate-700 hover:text-slate-900"
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </nav>
        </div>
      </header>

      <main className="flex-1 max-w-[1280px] w-full mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {activeTab === "studio" ? (
          <LiveSeedStudioTab />
        ) : loading ? (
          <div className="space-y-6" aria-busy="true" aria-label="Loading report">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {[0, 1, 2, 3].map((idx) => (
                <div
                  key={idx}
                  className="h-28 bg-white border border-slate-200 rounded-xl p-5 animate-pulse"
                >
                  <div className="h-3 w-24 bg-slate-200 rounded mb-4" />
                  <div className="h-7 w-32 bg-slate-200 rounded mb-2" />
                  <div className="h-3 w-40 bg-slate-100 rounded" />
                </div>
              ))}
            </div>
            <div className="h-72 bg-white border border-slate-200 rounded-xl animate-pulse" />
          </div>
        ) : loadError || !report ? (
          <div className="bg-white border border-red-200 rounded-xl p-6 max-w-2xl">
            <div className="flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
              <div className="space-y-2">
                <h2 className="text-base font-semibold text-slate-900">
                  Static Benchmark Artifact Unavailable
                </h2>
                <p className="text-sm text-slate-600 leading-relaxed">
                  {loadError ?? "Could not parse /data/report.json."}
                </p>
                <p className="text-xs font-mono text-slate-500">
                  Sync artifacts locally via: python scripts/sync_web_assets.py
                </p>
                <div className="pt-2 flex flex-wrap gap-3">
                  <button
                    type="button"
                    onClick={() => setReloadTick((n) => n + 1)}
                    className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-sky-600 hover:bg-sky-700 rounded-lg transition-colors"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    Retry Load
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab("studio")}
                    className="px-4 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors"
                  >
                    Open Live Seed Studio
                  </button>
                </div>
              </div>
            </div>
          </div>
        ) : activeTab === "overview" ? (
          <OverviewTab report={report} />
        ) : activeTab === "gallery" ? (
          <FailureGalleryTab items={report.failure_gallery} />
        ) : (
          <ValidationProofTab
            report={report}
            mutationReport={mutationReport}
          />
        )}
      </main>

      <footer className="border-t border-slate-200 bg-white mt-12">
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 text-xs text-slate-500">
          <span>
            PulseGrid VTF — Deterministic Multi-Series Telemetry Benchmark
          </span>
          {report?.generated_at_utc && (
            <span className="font-mono tabular-nums">
              Report Snapshot: {report.generated_at_utc.slice(0, 19).replace("T", " ")} UTC
            </span>
          )}
        </div>
      </footer>
    </div>
  );
}

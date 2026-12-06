"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import type {
  BenchmarkReport,
  MutationReportFile,
  RigorAuditReport,
} from "@/types/report";

interface ReportContextValue {
  report: BenchmarkReport | null;
  mutationReport: MutationReportFile | null;
  rigorAudit: RigorAuditReport | null;
  loading: boolean;
  error: string | null;
  reload: () => void;
}

const ReportContext = createContext<ReportContextValue | null>(null);

export function ReportProvider({ children }: { children: React.ReactNode }) {
  const [report, setReport] = useState<BenchmarkReport | null>(null);
  const [mutationReport, setMutationReport] =
    useState<MutationReportFile | null>(null);
  const [rigorAudit, setRigorAudit] = useState<RigorAuditReport | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [tick, setTick] = useState<number>(0);

  const reload = useCallback(() => {
    setTick((n) => n + 1);
  }, []);

  useEffect(() => {
    let cancelled = false;

    async function loadStaticArtifacts() {
      setLoading(true);
      setError(null);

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

        let rigorJson: RigorAuditReport | null = null;
        try {
          const rigorRes = await fetch("/data/rigor_audit.json", {
            cache: "no-store",
          });
          if (rigorRes.ok) {
            rigorJson = (await rigorRes.json()) as RigorAuditReport;
          }
        } catch {
          rigorJson = null;
        }

        if (!cancelled) {
          setReport(reportJson);
          setMutationReport(mutationJson);
          setRigorAudit(rigorJson);
        }
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof Error
              ? err.message
              : "Unable to load /data/report.json."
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
  }, [tick]);

  const value = useMemo<ReportContextValue>(
    () => ({
      report,
      mutationReport,
      rigorAudit,
      loading,
      error,
      reload,
    }),
    [report, mutationReport, rigorAudit, loading, error, reload]
  );

  return (
    <ReportContext.Provider value={value}>{children}</ReportContext.Provider>
  );
}

export function useBenchmarkReport(): ReportContextValue {
  const ctx = useContext(ReportContext);
  if (!ctx) {
    throw new Error("useBenchmarkReport must be used within a ReportProvider.");
  }
  return ctx;
}

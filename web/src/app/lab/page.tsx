"use client";

import { useBenchmarkReport } from "@/lib/report-context";
import { OverviewTab } from "@/components/OverviewTab";
import {
  ReportErrorPanel,
  ReportLoadingSkeleton,
} from "@/components/ReportStateFrame";

export default function BenchmarkLabPage() {
  const { report, loading, error, reload } = useBenchmarkReport();

  return (
    <div className="max-w-[1280px] mx-auto px-5 sm:px-8 xl:px-12 py-8 sm:py-12">
      {loading ? (
        <ReportLoadingSkeleton label="Loading benchmark…" />
      ) : error || !report ? (
        <ReportErrorPanel
          message={error ?? "Could not load /data/report.json."}
          onRetry={reload}
        />
      ) : (
        <OverviewTab report={report} />
      )}
    </div>
  );
}

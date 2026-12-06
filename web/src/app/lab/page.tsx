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
    <div className="max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10">
      {loading ? (
        <ReportLoadingSkeleton label="Loading benchmark telemetry..." />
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

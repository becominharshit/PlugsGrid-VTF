"use client";

import { useBenchmarkReport } from "@/lib/report-context";
import { ValidationProofTab } from "@/components/ValidationProofTab";
import {
  ReportErrorPanel,
  ReportLoadingSkeleton,
} from "@/components/ReportStateFrame";

export default function ValidationProofPage() {
  const { report, mutationReport, loading, error, reload } =
    useBenchmarkReport();

  return (
    <div className="max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10">
      {loading ? (
        <ReportLoadingSkeleton label="Loading mutation & blind audit evidence..." />
      ) : error || !report ? (
        <ReportErrorPanel
          message={error ?? "Could not load /data/report.json."}
          onRetry={reload}
        />
      ) : (
        <ValidationProofTab report={report} mutationReport={mutationReport} />
      )}
    </div>
  );
}

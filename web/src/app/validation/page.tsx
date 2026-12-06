"use client";

import { useBenchmarkReport } from "@/lib/report-context";
import { ValidationProofTab } from "@/components/ValidationProofTab";
import {
  ReportErrorPanel,
  ReportLoadingSkeleton,
} from "@/components/ReportStateFrame";

export default function ValidationProofPage() {
  const { report, mutationReport, rigorAudit, loading, error, reload } =
    useBenchmarkReport();

  return (
    <div className="max-w-[1280px] mx-auto px-5 sm:px-8 xl:px-12 py-8 sm:py-12">
      {loading ? (
        <ReportLoadingSkeleton label="Loading validation…" />
      ) : error || !report ? (
        <ReportErrorPanel
          message={error ?? "Could not load /data/report.json."}
          onRetry={reload}
        />
      ) : (
        <ValidationProofTab
          report={report}
          mutationReport={mutationReport}
          rigorAudit={rigorAudit}
        />
      )}
    </div>
  );
}

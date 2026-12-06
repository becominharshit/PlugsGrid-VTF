"use client";

import { useBenchmarkReport } from "@/lib/report-context";
import { FailureGalleryTab } from "@/components/FailureGalleryTab";
import {
  ReportErrorPanel,
  ReportLoadingSkeleton,
} from "@/components/ReportStateFrame";

export default function FailureGalleryPage() {
  const { report, loading, error, reload } = useBenchmarkReport();

  return (
    <div className="max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10">
      {loading ? (
        <ReportLoadingSkeleton label="Loading failure gallery..." />
      ) : error || !report ? (
        <ReportErrorPanel
          message={error ?? "Could not load /data/report.json."}
          onRetry={reload}
        />
      ) : (
        <FailureGalleryTab
          items={report.failure_gallery}
          models={report.models}
        />
      )}
    </div>
  );
}

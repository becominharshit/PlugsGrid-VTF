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
    <div className="max-w-[1280px] mx-auto px-5 sm:px-8 xl:px-12 py-8 sm:py-12">
      {loading ? (
        <ReportLoadingSkeleton label="Loading gallery…" />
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

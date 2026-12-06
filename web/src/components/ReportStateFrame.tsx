"use client";

import Link from "next/link";
import { AlertTriangle, RefreshCw } from "lucide-react";
import { PulseMatrixLoader } from "@/components/PulseMatrixLoader";

export function ReportLoadingSkeleton({
  label = "Loading benchmark…",
}: {
  label?: string;
}) {
  return (
    <div className="space-y-6" aria-busy="true" aria-label={label}>
      <div className="flex justify-start">
        <PulseMatrixLoader label={label} compact />
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {[0, 1, 2, 3].map((idx) => (
          <div
            key={idx}
            className="h-28 bg-surface border border-line rounded-xl p-5 motion-safe:animate-pulse"
          >
            <div className="h-3 w-24 bg-line rounded mb-4" />
            <div className="h-7 w-32 bg-line rounded mb-2" />
            <div className="h-3 w-40 bg-raised rounded" />
          </div>
        ))}
      </div>
      <div className="h-72 bg-surface border border-line rounded-2xl motion-safe:animate-pulse" />
    </div>
  );
}

export function ReportErrorPanel({
  message,
  onRetry,
}: {
  message: string;
  onRetry: () => void;
}) {
  return (
    <div className="bg-surface border border-danger/35 rounded-2xl p-6 max-w-2xl">
      <div className="flex items-start gap-3">
        <AlertTriangle className="w-5 h-5 text-danger shrink-0 mt-0.5" />
        <div className="space-y-2.5">
          <h2 className="text-base font-semibold text-ink">
            Benchmark data unavailable
          </h2>
          <p className="text-sm text-secondary leading-relaxed">{message}</p>
          <div className="pt-2 flex flex-wrap gap-3">
            <button
              type="button"
              onClick={onRetry}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold primary-action rounded-xl transition-opacity hover:opacity-90"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Retry
            </button>
            <Link
              href="/studio"
              className="px-4 py-2 text-xs font-semibold text-ink bg-raised hover:bg-line border border-line-strong rounded-xl transition-colors"
            >
              Open Studio
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}

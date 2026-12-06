"use client";

import Link from "next/link";
import { AlertTriangle, RefreshCw } from "lucide-react";
import { PulseMatrixLoader } from "@/components/PulseMatrixLoader";

export function ReportLoadingSkeleton({
  label = "Loading verified report...",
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
            className="h-28 bg-[#09090B] border border-[#1F1F22] rounded-xl p-5 animate-pulse"
          >
            <div className="h-3 w-24 bg-[#1F1F22] rounded mb-4" />
            <div className="h-7 w-32 bg-[#1F1F22] rounded mb-2" />
            <div className="h-3 w-40 bg-[#141417] rounded" />
          </div>
        ))}
      </div>
      <div className="h-72 bg-[#09090B] border border-[#1F1F22] rounded-2xl animate-pulse" />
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
    <div className="bg-[#09090B] border border-[#FF2E54]/35 rounded-2xl p-6 max-w-2xl">
      <div className="flex items-start gap-3">
        <AlertTriangle className="w-5 h-5 text-[#FF2E54] shrink-0 mt-0.5" />
        <div className="space-y-2.5">
          <h2 className="text-base font-semibold text-[#FAFAFA]">
            Static Benchmark Artifact Unavailable
          </h2>
          <p className="text-sm text-[#A1A1AA] leading-relaxed">{message}</p>
          <p className="text-xs font-mono text-[#71717A]">
            Sync artifacts locally via: uv run python scripts/sync_web_assets.py
          </p>
          <div className="pt-2 flex flex-wrap gap-3">
            <button
              type="button"
              onClick={onRetry}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-[#000000] bg-gradient-to-r from-[#FF6B00] to-[#FFB84D] rounded-xl transition-opacity hover:opacity-90"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Retry Load
            </button>
            <Link
              href="/studio"
              className="px-4 py-2 text-xs font-semibold text-[#FAFAFA] bg-[#141417] hover:bg-[#1F1F22] border border-[#2E2E33] rounded-xl transition-colors"
            >
              Open Live Seed Studio
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}

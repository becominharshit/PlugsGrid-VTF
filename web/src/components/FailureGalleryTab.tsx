"use client";

import { useMemo, useState } from "react";
import { ImageOff, RotateCcw, X, ZoomIn } from "lucide-react";
import type { FailureGalleryItem } from "@/types/report";
import {
  formatFailureCategoryLabel,
  formatShortModelId,
  formatTaskTypeLabel,
  normalizePublicImagePath,
} from "@/types/report";

interface FailureGalleryTabProps {
  items: FailureGalleryItem[];
}

function ChartThumbnail({
  src,
  alt,
  taskId,
  onZoom,
}: {
  src: string;
  alt: string;
  taskId: string;
  onZoom: () => void;
}) {
  const [failed, setFailed] = useState(false);

  if (failed) {
    return (
      <div className="w-full aspect-[3/2] bg-slate-100 border-b border-slate-200 flex flex-col items-center justify-center p-4 text-center">
        <ImageOff className="w-6 h-6 text-slate-400 mb-2" />
        <p className="text-xs font-medium text-slate-600">
          Chart PNG not synced to /public/images
        </p>
        <p className="text-[11px] font-mono text-slate-400 mt-0.5">{taskId}</p>
      </div>
    );
  }

  return (
    <button
      type="button"
      onClick={onZoom}
      aria-label={`Inspect chart for ${taskId}`}
      className="group relative block w-full aspect-[3/2] bg-slate-50 border-b border-slate-200 overflow-hidden focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-600"
    >
      <img
        src={src}
        alt={alt}
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className="w-full h-full object-contain bg-white"
      />
      <span className="absolute bottom-2.5 right-2.5 inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium text-slate-700 bg-white/95 border border-slate-200 rounded-md opacity-0 group-hover:opacity-100 transition-opacity">
        <ZoomIn className="w-3.5 h-3.5" />
        Inspect
      </span>
    </button>
  );
}

function failureCategoryTone(category: string): string {
  switch (category) {
    case "LANGUAGE_PRIOR_BIAS":
      return "text-[#DC2626] bg-red-50 border-red-200";
    case "MULTI_HOP_LOGIC_ERROR":
      return "text-amber-800 bg-amber-50 border-amber-200";
    case "SPATIAL_CROSSING_ERROR":
      return "text-sky-800 bg-sky-50 border-sky-200";
    case "OFF_BY_ONE_PERCEPTION":
      return "text-slate-700 bg-slate-100 border-slate-200";
    default:
      return "text-slate-700 bg-slate-100 border-slate-200";
  }
}

export function FailureGalleryTab({ items }: FailureGalleryTabProps) {
  const [selectedModel, setSelectedModel] = useState<string>("all");
  const [selectedDifficulty, setSelectedDifficulty] = useState<string>("all");
  const [selectedCategory, setSelectedCategory] = useState<string>("all");
  const [zoomedItem, setZoomedItem] = useState<FailureGalleryItem | null>(null);

  const uniqueModels = useMemo(
    () => Array.from(new Set(items.map((i) => i.model_id))).sort(),
    [items]
  );
  const uniqueCategories = useMemo(
    () => Array.from(new Set(items.map((i) => i.failure_category))).sort(),
    [items]
  );

  const filteredItems = useMemo(() => {
    return items.filter((item) => {
      if (selectedModel !== "all" && item.model_id !== selectedModel) {
        return false;
      }
      if (
        selectedDifficulty !== "all" &&
        item.difficulty !== selectedDifficulty
      ) {
        return false;
      }
      if (
        selectedCategory !== "all" &&
        item.failure_category !== selectedCategory
      ) {
        return false;
      }
      return true;
    });
  }, [items, selectedModel, selectedDifficulty, selectedCategory]);

  const hasActiveFilters =
    selectedModel !== "all" ||
    selectedDifficulty !== "all" ||
    selectedCategory !== "all";

  function resetFilters() {
    setSelectedModel("all");
    setSelectedDifficulty("all");
    setSelectedCategory("all");
  }

  return (
    <div className="space-y-6">
      {/* Filter Toolbar */}
      <section className="bg-white border border-slate-200 rounded-xl p-5">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 flex-1">
            <div>
              <label
                htmlFor="filter-model"
                className="block text-xs font-medium text-slate-600 mb-1.5"
              >
                Model
              </label>
              <select
                id="filter-model"
                value={selectedModel}
                onChange={(e) => setSelectedModel(e.target.value)}
                className="w-full h-10 px-3 text-sm bg-white border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-sky-600"
              >
                <option value="all">All models ({uniqueModels.length})</option>
                {uniqueModels.map((modelId) => (
                  <option key={modelId} value={modelId}>
                    {modelId}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="filter-difficulty"
                className="block text-xs font-medium text-slate-600 mb-1.5"
              >
                Difficulty
              </label>
              <select
                id="filter-difficulty"
                value={selectedDifficulty}
                onChange={(e) => setSelectedDifficulty(e.target.value)}
                className="w-full h-10 px-3 text-sm bg-white border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-sky-600"
              >
                <option value="all">All difficulties</option>
                <option value="easy">Easy</option>
                <option value="medium">Medium</option>
                <option value="hard">Hard</option>
              </select>
            </div>

            <div>
              <label
                htmlFor="filter-category"
                className="block text-xs font-medium text-slate-600 mb-1.5"
              >
                Failure Category
              </label>
              <select
                id="filter-category"
                value={selectedCategory}
                onChange={(e) => setSelectedCategory(e.target.value)}
                className="w-full h-10 px-3 text-sm bg-white border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-sky-600"
              >
                <option value="all">
                  All categories ({uniqueCategories.length})
                </option>
                {uniqueCategories.map((cat) => (
                  <option key={cat} value={cat}>
                    {formatFailureCategoryLabel(cat)}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex items-center justify-between lg:justify-end gap-4 pt-1">
            <span className="text-xs font-mono tabular-nums text-slate-500 whitespace-nowrap">
              Showing {filteredItems.length} of {items.length} failures
            </span>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={resetFilters}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Reset
              </button>
            )}
          </div>
        </div>
      </section>

      {/* Gallery Grid */}
      {filteredItems.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center">
          <p className="text-sm font-semibold text-slate-900">
            No failures match the active filter combination
          </p>
          <p className="text-xs text-slate-500 mt-1">
            Try clearing one or more filters to inspect curated diagnostic cases.
          </p>
          {hasActiveFilters && (
            <button
              type="button"
              onClick={resetFilters}
              className="mt-4 px-4 py-2 text-xs font-semibold text-white bg-[#0284C7] hover:bg-sky-700 rounded-lg transition-colors"
            >
              Reset Filters
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {filteredItems.map((item) => {
            const imgSrc = normalizePublicImagePath(item.image_relpath);
            return (
              <article
                key={`${item.model_id}-${item.task_id}`}
                className="bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col"
              >
                <ChartThumbnail
                  src={imgSrc}
                  alt={`Telemetry chart for ${item.task_id}`}
                  taskId={item.task_id}
                  onZoom={() => setZoomedItem(item)}
                />

                <div className="p-5 flex-1 flex flex-col justify-between space-y-4">
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500 font-mono">
                        <span className="font-semibold text-slate-800">
                          {formatShortModelId(item.model_id)}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="capitalize">{item.difficulty}</span>
                        <span aria-hidden="true">·</span>
                        <span>{formatTaskTypeLabel(item.task_type)}</span>
                      </div>
                      <span
                        className={`px-2.5 py-0.5 text-[11px] font-semibold font-mono border rounded-full whitespace-nowrap ${failureCategoryTone(
                          item.failure_category
                        )}`}
                      >
                        {formatFailureCategoryLabel(item.failure_category)}
                      </span>
                    </div>

                    <p className="text-sm text-slate-900 leading-relaxed">
                      {item.question}
                    </p>
                  </div>

                  <div className="space-y-3 pt-2 border-t border-slate-100">
                    <div className="grid grid-cols-2 gap-3">
                      <div className="bg-emerald-50/70 border border-emerald-200 rounded-lg px-3 py-2">
                        <p className="text-[11px] font-medium text-emerald-800">
                          Expected Ground Truth
                        </p>
                        <p className="mt-0.5 text-base font-bold font-mono tabular-nums text-emerald-950">
                          {String(item.expected_answer)}
                        </p>
                      </div>
                      <div className="bg-red-50/70 border border-red-200 rounded-lg px-3 py-2">
                        <p className="text-[11px] font-medium text-[#DC2626]">
                          Model Predicted
                        </p>
                        <p className="mt-0.5 text-base font-bold font-mono tabular-nums text-red-950">
                          {item.parsed_answer !== null
                            ? String(item.parsed_answer)
                            : "PARSE_ERROR"}
                        </p>
                      </div>
                    </div>

                    {item.brief_evidence && (
                      <div>
                        <p className="text-[11px] font-medium text-slate-500">
                          Model Brief Evidence
                        </p>
                        <p className="mt-0.5 text-xs text-slate-700 leading-relaxed">
                          &ldquo;{item.brief_evidence}&rdquo;
                        </p>
                      </div>
                    )}

                    <p className="text-[11px] font-mono text-slate-500">
                      {item.task_id} — {item.diagnostic_note}
                    </p>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Zoom Modal */}
      {zoomedItem && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/75 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label={`Zoomed chart ${zoomedItem.task_id}`}
          onClick={() => setZoomedItem(null)}
        >
          <div
            className="bg-white border border-slate-200 rounded-xl max-w-4xl w-full overflow-hidden shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-4">
              <div className="text-xs font-mono text-slate-700 truncate">
                {zoomedItem.task_id} · {zoomedItem.model_id} · Expected{" "}
                <strong>{String(zoomedItem.expected_answer)}</strong> vs
                Predicted{" "}
                <strong>{String(zoomedItem.parsed_answer ?? "NULL")}</strong>
              </div>
              <button
                type="button"
                onClick={() => setZoomedItem(null)}
                aria-label="Close chart preview"
                className="p-1.5 text-slate-500 hover:text-slate-900 rounded-lg hover:bg-slate-100 transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 bg-slate-50 flex items-center justify-center">
              <img
                src={normalizePublicImagePath(zoomedItem.image_relpath)}
                alt={`Full resolution telemetry chart ${zoomedItem.task_id}`}
                referrerPolicy="no-referrer"
                className="w-full max-h-[75vh] object-contain rounded border border-slate-200 bg-white"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

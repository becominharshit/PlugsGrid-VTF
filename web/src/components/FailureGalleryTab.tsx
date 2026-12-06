"use client";

import { useEffect, useMemo, useState } from "react";
import { ImageOff, RotateCcw, X, ZoomIn } from "lucide-react";
import type { FailureGalleryItem, ModelSummary } from "@/types/report";
import {
  formatFailureCategoryLabel,
  formatShortModelId,
  formatTaskTypeLabel,
  normalizePublicImagePath,
} from "@/types/report";

interface FailureGalleryTabProps {
  items: FailureGalleryItem[];
  models?: Record<string, ModelSummary>;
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
      <div className="w-full aspect-[3/2] bg-[#0D0D0F] border-b border-[#1F1F22] flex flex-col items-center justify-center p-4 text-center">
        <ImageOff className="w-6 h-6 text-[#71717A] mb-2" />
        <p className="text-xs font-medium text-[#A1A1AA]">
          Chart PNG not synced to /public/images
        </p>
        <p className="text-[11px] font-mono text-[#71717A] mt-0.5">{taskId}</p>
      </div>
    );
  }

  return (
    <button
      type="button"
      onClick={onZoom}
      aria-label={`Inspect chart for ${taskId}`}
      className="group relative block w-full aspect-[3/2] bg-[#050506] border-b border-[#1F1F22] overflow-hidden focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6B00]"
    >
      <img
        src={src}
        alt={alt}
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className="w-full h-full object-contain bg-[#09090B]"
      />
      <span className="absolute bottom-2.5 right-2.5 inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-medium text-[#FAFAFA] bg-[#000000]/90 border border-[#2E2E33] rounded-lg opacity-0 group-hover:opacity-100 transition-opacity">
        <ZoomIn className="w-3.5 h-3.5 text-[#FFB84D]" />
        Inspect 768×512
      </span>
    </button>
  );
}

function categoryTextTone(category: string): string {
  switch (category) {
    case "LANGUAGE_PRIOR_BIAS":
      return "text-[#FF2E54]";
    case "MULTI_HOP_LOGIC_ERROR":
      return "text-[#FFB84D]";
    case "SPATIAL_CROSSING_ERROR":
      return "text-[#FF9500]";
    default:
      return "text-[#A1A1AA]";
  }
}

export function FailureGalleryTab({
  items,
  models = {},
}: FailureGalleryTabProps) {
  const [selectedModel, setSelectedModel] = useState<string>("all");
  const [selectedDifficulty, setSelectedDifficulty] = useState<string>("all");
  const [selectedCategory, setSelectedCategory] = useState<string>("all");
  const [zoomedItem, setZoomedItem] = useState<FailureGalleryItem | null>(null);

  useEffect(() => {
    if (!zoomedItem) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setZoomedItem(null);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [zoomedItem]);

  const sortedModels = useMemo(
    () =>
      Object.values(models).sort(
        (a, b) => b.overall_accuracy_pct - a.overall_accuracy_pct
      ),
    [models]
  );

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
      <div className="space-y-1.5 pb-6 border-b border-[#1F1F22]">
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#FAFAFA]">
          Diagnostic Failure Gallery
        </h1>
        <p className="text-sm text-[#A1A1AA] max-w-2xl">
          Inspect real 768×512 Matplotlib chart failures alongside ground truth
          computed deterministically from source data, model predictions, and
          raw visual evidence.
        </p>
      </div>

      {/* Costume-Twin Consistency Callout */}
      {sortedModels.length > 0 && (
        <section
          aria-label="Costume-Twin Consistency Callout"
          className="shining-border-card shining-border-subtle rounded-2xl p-5"
        >
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="space-y-1 max-w-xl">
              <h2 className="text-sm font-semibold text-[#FAFAFA]">
                Metamorphic Costume-Twin Consistency
              </h2>
              <p className="text-xs text-[#A1A1AA] leading-relaxed">
                Identical mathematical world states restyled between{" "}
                <span className="font-mono text-[#FAFAFA]">clinical_light</span>{" "}
                and <span className="font-mono text-[#FAFAFA]">icu_dark</span>{" "}
                flip model answers ~30% of the time, exposing surface-style
                fragility.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 shrink-0">
              {sortedModels.map((model) => {
                const twin = model.costume_twin_consistency;
                const [low, high] = twin.wilson_ci_95;
                return (
                  <div
                    key={model.model_id}
                    className="bg-[#0D0D0F] border border-[#1F1F22] rounded-xl px-4 py-3"
                  >
                    <p className="text-[11px] font-mono text-[#A1A1AA]">
                      {formatShortModelId(model.model_id)}
                    </p>
                    <p className="mt-1 text-lg font-bold font-mono tabular-nums text-[#FFB84D]">
                      {twin.consistency_pct.toFixed(2)}%
                    </p>
                    <p className="text-[11px] font-mono tabular-nums text-[#71717A]">
                      {twin.consistent_pairs}/{twin.total_pairs} pairs · 95% CI [
                      {low.toFixed(1)}–{high.toFixed(1)}%]
                    </p>
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      )}

      {/* Filter Toolbar */}
      <section className="bg-[#09090B] border border-[#1F1F22] rounded-2xl p-5">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 flex-1">
            <div>
              <label
                htmlFor="filter-model"
                className="block text-xs font-medium text-[#A1A1AA] mb-1.5"
              >
                Model
              </label>
              <select
                id="filter-model"
                value={selectedModel}
                onChange={(e) => setSelectedModel(e.target.value)}
                className="w-full h-10 px-3 text-sm bg-[#0A0A0A] border border-[#1F1F22] rounded-xl text-[#FAFAFA] focus:outline-none focus:ring-2 focus:ring-[#FF6B00]"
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
                className="block text-xs font-medium text-[#A1A1AA] mb-1.5"
              >
                Difficulty
              </label>
              <select
                id="filter-difficulty"
                value={selectedDifficulty}
                onChange={(e) => setSelectedDifficulty(e.target.value)}
                className="w-full h-10 px-3 text-sm bg-[#0A0A0A] border border-[#1F1F22] rounded-xl text-[#FAFAFA] focus:outline-none focus:ring-2 focus:ring-[#FF6B00]"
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
                className="block text-xs font-medium text-[#A1A1AA] mb-1.5"
              >
                Failure Category
              </label>
              <select
                id="filter-category"
                value={selectedCategory}
                onChange={(e) => setSelectedCategory(e.target.value)}
                className="w-full h-10 px-3 text-sm bg-[#0A0A0A] border border-[#1F1F22] rounded-xl text-[#FAFAFA] focus:outline-none focus:ring-2 focus:ring-[#FF6B00]"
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
            <span className="text-xs font-mono tabular-nums text-[#71717A] whitespace-nowrap">
              Showing {filteredItems.length} of {items.length} failures
            </span>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={resetFilters}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#FAFAFA] bg-[#141417] hover:bg-[#1F1F22] border border-[#2E2E33] rounded-xl transition-colors whitespace-nowrap"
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
        <div className="bg-[#09090B] border border-[#1F1F22] rounded-2xl p-10 text-center">
          <p className="text-sm font-semibold text-[#FAFAFA]">
            No failures match the active filter combination
          </p>
          <p className="text-xs text-[#A1A1AA] mt-1">
            Clear one or more filters to inspect curated diagnostic cases.
          </p>
          {hasActiveFilters && (
            <button
              type="button"
              onClick={resetFilters}
              className="mt-4 px-4 py-2 text-xs font-semibold text-[#000000] bg-gradient-to-r from-[#FF6B00] to-[#FFB84D] rounded-xl transition-opacity hover:opacity-90"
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
                className="bg-[#09090B] border border-[#1F1F22] hover:border-[#2E2E33] rounded-2xl overflow-hidden flex flex-col transition-colors"
              >
                <ChartThumbnail
                  src={imgSrc}
                  alt={`Telemetry chart for ${item.task_id}`}
                  taskId={item.task_id}
                  onZoom={() => setZoomedItem(item)}
                />

                <div className="p-5 flex-1 flex flex-col justify-between space-y-4">
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono">
                      <div className="flex flex-wrap items-center gap-1.5 text-[#71717A]">
                        <span className="font-semibold text-[#FAFAFA]">
                          {formatShortModelId(item.model_id)}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="capitalize">{item.difficulty}</span>
                        <span aria-hidden="true">·</span>
                        <span>{formatTaskTypeLabel(item.task_type)}</span>
                      </div>
                      <span
                        className={`font-semibold ${categoryTextTone(
                          item.failure_category
                        )}`}
                      >
                        {formatFailureCategoryLabel(item.failure_category)}
                      </span>
                    </div>

                    <p className="text-sm text-[#FAFAFA] leading-relaxed">
                      {item.question}
                    </p>
                  </div>

                  <div className="space-y-3 pt-3 border-t border-[#1F1F22]">
                    <div className="grid grid-cols-2 gap-3">
                      <div className="bg-[#00E599]/[0.06] border border-[#00E599]/25 rounded-xl px-3.5 py-2.5">
                        <p className="text-[11px] font-medium text-[#00E599]">
                          Expected Ground Truth
                        </p>
                        <p className="mt-0.5 text-base font-bold font-mono tabular-nums text-[#FAFAFA]">
                          {String(item.expected_answer)}
                        </p>
                      </div>
                      <div className="bg-[#FF2E54]/[0.07] border border-[#FF2E54]/30 rounded-xl px-3.5 py-2.5">
                        <p className="text-[11px] font-medium text-[#FF2E54]">
                          Model Predicted
                        </p>
                        <p className="mt-0.5 text-base font-bold font-mono tabular-nums text-[#FAFAFA]">
                          {item.parsed_answer !== null
                            ? String(item.parsed_answer)
                            : "PARSE_ERROR"}
                        </p>
                      </div>
                    </div>

                    {item.brief_evidence && (
                      <div>
                        <p className="text-[11px] font-medium text-[#71717A]">
                          Model Brief Evidence
                        </p>
                        <p className="mt-0.5 text-xs text-[#A1A1AA] leading-relaxed line-clamp-3">
                          &ldquo;{item.brief_evidence}&rdquo;
                        </p>
                      </div>
                    )}

                    <p className="text-[11px] font-mono text-[#71717A]">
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
          className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label={`Zoomed chart ${zoomedItem.task_id}`}
          onClick={() => setZoomedItem(null)}
        >
          <div
            className="bg-[#09090B] border border-[#2E2E33] rounded-2xl max-w-4xl w-full overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-3.5 border-b border-[#1F1F22] flex items-center justify-between gap-4">
              <div className="text-xs font-mono text-[#A1A1AA] truncate">
                <span className="text-[#FAFAFA]">{zoomedItem.task_id}</span> ·{" "}
                {zoomedItem.model_id} · Expected{" "}
                <strong className="text-[#00E599]">
                  {String(zoomedItem.expected_answer)}
                </strong>{" "}
                vs Predicted{" "}
                <strong className="text-[#FF2E54]">
                  {String(zoomedItem.parsed_answer ?? "NULL")}
                </strong>
              </div>
              <button
                type="button"
                onClick={() => setZoomedItem(null)}
                aria-label="Close chart preview"
                className="p-1.5 text-[#A1A1AA] hover:text-[#FAFAFA] rounded-lg hover:bg-[#141417] transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 bg-[#000000] flex items-center justify-center">
              <img
                src={normalizePublicImagePath(zoomedItem.image_relpath)}
                alt={`Full resolution telemetry chart ${zoomedItem.task_id}`}
                referrerPolicy="no-referrer"
                className="w-full max-h-[75vh] object-contain rounded-lg border border-[#1F1F22]"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

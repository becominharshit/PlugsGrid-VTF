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
      <div className="w-full aspect-[3/2] bg-raised border-b border-line flex flex-col items-center justify-center p-4 text-center">
        <ImageOff className="w-6 h-6 text-muted mb-2" />
        <p className="text-xs font-medium text-secondary">
          Chart PNG not synced to /public/images
        </p>
        <p className="text-[11px] font-mono text-muted mt-0.5">{taskId}</p>
      </div>
    );
  }

  return (
    <button
      type="button"
      onClick={onZoom}
      aria-label={`Inspect chart for ${taskId}`}
      className="group relative block w-full aspect-[3/2] bg-canvas border-b border-line overflow-hidden focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-strong"
    >
      <img
        src={src}
        alt={alt}
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className="w-full h-full object-contain bg-surface"
      />
      <span className="absolute bottom-2.5 right-2.5 inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-medium text-ink bg-canvas/90 border border-line-strong rounded-lg opacity-0 group-hover:opacity-100 transition-opacity">
        <ZoomIn className="w-3.5 h-3.5 text-accent" />
        Inspect 768×512
      </span>
    </button>
  );
}

function categoryTextTone(category: string): string {
  switch (category) {
    case "LANGUAGE_PRIOR_BIAS":
      return "text-danger";
    case "MULTI_HOP_LOGIC_ERROR":
      return "text-accent";
    case "SPATIAL_CROSSING_ERROR":
      return "text-accent";
    default:
      return "text-secondary";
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
    <div className="page-enter space-y-6">
      <div className="space-y-1.5 pb-6 border-b border-line">
        <h1 className="text-3xl sm:text-4xl font-semibold tracking-tight text-ink">
          Failure Gallery
        </h1>
        <p className="text-sm text-secondary max-w-2xl">
          Inspect the charts models misread and compare their answers with the ground truth.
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
              <h2 className="text-sm font-semibold text-ink">
                Consistency across chart styles
              </h2>
              <p className="text-xs text-secondary leading-relaxed">
                Identical mathematical world states restyled between{" "}
                <span className="font-mono text-ink">clinical_light</span>{" "}
                and <span className="font-mono text-ink">icu_dark</span>{" "}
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
                    className="bg-raised border border-line rounded-xl px-4 py-3"
                  >
                    <p className="text-[11px] font-mono text-secondary">
                      {formatShortModelId(model.model_id)}
                    </p>
                    <p className="mt-1 text-lg font-bold font-mono tabular-nums text-accent">
                      {twin.consistency_pct.toFixed(2)}%
                    </p>
                    <p className="text-[11px] font-mono tabular-nums text-muted">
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
      <section className="bg-surface border border-line rounded-2xl p-5">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 flex-1">
            <div>
              <label
                htmlFor="filter-model"
                className="block text-xs font-medium text-secondary mb-1.5"
              >
                Model
              </label>
              <select
                id="filter-model"
                value={selectedModel}
                onChange={(e) => setSelectedModel(e.target.value)}
                className="w-full h-10 px-3 text-sm bg-surface border border-line rounded-xl text-ink focus:outline-none focus:ring-2 focus:ring-accent-strong"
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
                className="block text-xs font-medium text-secondary mb-1.5"
              >
                Difficulty
              </label>
              <select
                id="filter-difficulty"
                value={selectedDifficulty}
                onChange={(e) => setSelectedDifficulty(e.target.value)}
                className="w-full h-10 px-3 text-sm bg-surface border border-line rounded-xl text-ink focus:outline-none focus:ring-2 focus:ring-accent-strong"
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
                className="block text-xs font-medium text-secondary mb-1.5"
              >
                Failure Category
              </label>
              <select
                id="filter-category"
                value={selectedCategory}
                onChange={(e) => setSelectedCategory(e.target.value)}
                className="w-full h-10 px-3 text-sm bg-surface border border-line rounded-xl text-ink focus:outline-none focus:ring-2 focus:ring-accent-strong"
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
            <span className="text-xs font-mono tabular-nums text-muted whitespace-nowrap">
              Showing {filteredItems.length} of {items.length} failures
            </span>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={resetFilters}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-ink bg-raised hover:bg-line border border-line-strong rounded-xl transition-colors whitespace-nowrap"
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
        <div className="bg-surface border border-line rounded-2xl p-10 text-center">
          <p className="text-sm font-semibold text-ink">
            No failures match the active filter combination
          </p>
          <p className="text-xs text-secondary mt-1">
            Clear one or more filters to inspect curated diagnostic cases.
          </p>
          {hasActiveFilters && (
            <button
              type="button"
              onClick={resetFilters}
              className="mt-4 px-4 py-2 text-xs font-semibold primary-action rounded-xl transition-opacity hover:opacity-90"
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
                className="bg-surface border border-line hover:border-line-strong rounded-2xl overflow-hidden flex flex-col transition-colors"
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
                      <div className="flex flex-wrap items-center gap-1.5 text-muted">
                        <span className="font-semibold text-ink">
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

                    <p className="text-sm text-ink leading-relaxed">
                      {item.question}
                    </p>
                  </div>

                  <div className="space-y-3 pt-3 border-t border-line">
                    <div className="grid grid-cols-2 gap-3">
                      <div className="bg-success/[0.06] border border-success/25 rounded-xl px-3.5 py-2.5">
                        <p className="text-[11px] font-medium text-success">
                          Expected Ground Truth
                        </p>
                        <p className="mt-0.5 text-base font-bold font-mono tabular-nums text-ink">
                          {String(item.expected_answer)}
                        </p>
                      </div>
                      <div className="bg-danger/[0.07] border border-danger/30 rounded-xl px-3.5 py-2.5">
                        <p className="text-[11px] font-medium text-danger">
                          Model Predicted
                        </p>
                        <p className="mt-0.5 text-base font-bold font-mono tabular-nums text-ink">
                          {item.parsed_answer !== null
                            ? String(item.parsed_answer)
                            : "PARSE_ERROR"}
                        </p>
                      </div>
                    </div>

                    {item.brief_evidence && (
                      <div>
                        <p className="text-[11px] font-medium text-muted">
                          Model Brief Evidence
                        </p>
                        <p className="mt-0.5 text-xs text-secondary leading-relaxed line-clamp-3">
                          &ldquo;{item.brief_evidence}&rdquo;
                        </p>
                      </div>
                    )}

                    <p className="text-[11px] font-mono text-muted">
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
            className="bg-surface border border-line-strong rounded-2xl max-w-4xl w-full overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-3.5 border-b border-line flex items-center justify-between gap-4">
              <div className="text-xs font-mono text-secondary truncate">
                <span className="text-ink">{zoomedItem.task_id}</span> ·{" "}
                {zoomedItem.model_id} · Expected{" "}
                <strong className="text-success">
                  {String(zoomedItem.expected_answer)}
                </strong>{" "}
                vs Predicted{" "}
                <strong className="text-danger">
                  {String(zoomedItem.parsed_answer ?? "NULL")}
                </strong>
              </div>
              <button
                type="button"
                onClick={() => setZoomedItem(null)}
                aria-label="Close chart preview"
                className="p-1.5 text-secondary hover:text-ink rounded-lg hover:bg-raised transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 bg-canvas flex items-center justify-center">
              <img
                src={normalizePublicImagePath(zoomedItem.image_relpath)}
                alt={`Full resolution telemetry chart ${zoomedItem.task_id}`}
                referrerPolicy="no-referrer"
                className="w-full max-h-[75vh] object-contain rounded-lg border border-line"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

"use client";

import { useEffect, useMemo, useRef, useState } from "react";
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
          Chart image unavailable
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
        loading="lazy"
        decoding="async"
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className="w-full h-full object-contain bg-surface"
      />
      <span aria-hidden="true" className="absolute bottom-2.5 right-2.5 inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-ink bg-canvas/90 border border-line-strong rounded-md transition-colors group-hover:border-accent-strong/70 group-focus-visible:border-accent-strong">
        <ZoomIn className="w-3.5 h-3.5 text-accent" />
        Open chart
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
  const chartDialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    if (!zoomedItem) return;
    const dialog = chartDialogRef.current;
    dialog?.showModal();
    return () => dialog?.close();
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
          aria-labelledby="chart-consistency"
          className="shining-border-card shining-border-subtle rounded-2xl p-5"
        >
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="space-y-1 max-w-xl">
              <h2 id="chart-consistency" className="text-sm font-semibold text-ink">
                Consistency across chart styles
              </h2>
              <p className="text-xs text-secondary leading-relaxed">
                How often models give the same answer when identical readings are shown in light and dark charts.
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
            <span role="status" className="text-xs tabular-nums text-secondary">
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
            No matching charts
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
                className="shining-border-card shining-border-subtle rounded-2xl overflow-hidden flex flex-col"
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
                          Verified answer
                        </p>
                        <p className="mt-0.5 text-base font-bold font-mono tabular-nums text-ink">
                          {String(item.expected_answer)}
                        </p>
                      </div>
                      <div className="bg-danger/[0.07] border border-danger/30 rounded-xl px-3.5 py-2.5">
                        <p className="text-[11px] font-medium text-danger">
                          Model answer
                        </p>
                        <p className="mt-0.5 text-base font-bold font-mono tabular-nums text-ink">
                          {item.parsed_answer !== null
                            ? String(item.parsed_answer)
                            : "Unreadable answer"}
                        </p>
                      </div>
                    </div>

                    {item.brief_evidence && (
                      <div>
                        <p className="text-[11px] font-medium text-muted">
                          Model explanation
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

      <dialog
        ref={chartDialogRef}
        aria-labelledby="chart-dialog-title"
        onClose={() => setZoomedItem(null)}
        onClick={(event) => {
          if (event.target === event.currentTarget) event.currentTarget.close();
        }}
        className="fixed inset-0 m-auto max-h-[calc(100dvh_-_2rem)] w-[calc(100%_-_2rem)] max-w-4xl overflow-auto rounded-2xl border border-line-strong bg-surface p-0 text-ink shadow-2xl backdrop:bg-black/85"
      >
        {zoomedItem && (
          <div>
            <div className="px-5 py-3.5 border-b border-line flex items-center justify-between gap-4">
              <div className="min-w-0">
                <h2 id="chart-dialog-title" className="text-sm font-semibold">
                  {formatTaskTypeLabel(zoomedItem.task_type)}
                </h2>
                <p className="mt-1 break-all font-mono text-xs text-muted">{zoomedItem.task_id}</p>
              </div>
              <button
                type="button"
                onClick={() => chartDialogRef.current?.close()}
                aria-label="Close chart preview"
                autoFocus
                className="grid size-10 shrink-0 place-items-center rounded-lg text-secondary transition-colors hover:bg-raised hover:text-ink"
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
            <div className="flex flex-wrap gap-x-5 gap-y-2 border-t border-line px-5 py-3.5 text-xs text-secondary">
              <span>Verified answer <strong className="ml-1 text-success">{String(zoomedItem.expected_answer)}</strong></span>
              <span>{formatShortModelId(zoomedItem.model_id)} <strong className="ml-1 text-danger">{String(zoomedItem.parsed_answer ?? "Unreadable answer")}</strong></span>
            </div>
          </div>
        )}
      </dialog>
    </div>
  );
}

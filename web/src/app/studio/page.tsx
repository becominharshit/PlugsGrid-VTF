"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { LiveSeedStudioTab } from "@/components/LiveSeedStudioTab";
import { PulseMatrixLoader } from "@/components/PulseMatrixLoader";
import type { DifficultyTier, TaskType, ThemeMode } from "@/types/report";

const VALID_TASK_TYPES = new Set<TaskType>([
  "curve_crossings",
  "threshold_breach",
  "counterfactual_peak",
]);
const VALID_DIFFICULTIES = new Set<DifficultyTier>(["easy", "medium", "hard"]);
const VALID_THEMES = new Set<ThemeMode>(["clinical_light", "icu_dark"]);

function StudioInner() {
  const params = useSearchParams();
  const rawSeed = params.get("seed");
  const rawTaskType = params.get("task_type") as TaskType | null;
  const rawDifficulty = params.get("difficulty") as DifficultyTier | null;
  const rawTheme = params.get("theme") as ThemeMode | null;

  const parsedSeed = rawSeed ? Number.parseInt(rawSeed, 10) : 2026;
  const initialSeed =
    Number.isFinite(parsedSeed) && parsedSeed >= 0 ? parsedSeed : 2026;
  const initialTaskType: TaskType =
    rawTaskType && VALID_TASK_TYPES.has(rawTaskType)
      ? rawTaskType
      : "curve_crossings";
  const initialDifficulty: DifficultyTier =
    rawDifficulty && VALID_DIFFICULTIES.has(rawDifficulty)
      ? rawDifficulty
      : "medium";
  const initialTheme: ThemeMode =
    rawTheme && VALID_THEMES.has(rawTheme) ? rawTheme : "icu_dark";

  return (
    <LiveSeedStudioTab
      key={`${initialSeed}-${initialTaskType}-${initialDifficulty}-${initialTheme}`}
      initialSeed={initialSeed}
      initialTaskType={initialTaskType}
      initialDifficulty={initialDifficulty}
      initialTheme={initialTheme}
    />
  );
}

export default function LiveSeedStudioPage() {
  return (
    <div className="max-w-[1280px] mx-auto px-5 sm:px-8 xl:px-12 py-8 sm:py-12">
      <Suspense
        fallback={
          <div className="py-12">
            <PulseMatrixLoader label="Loading Studio…" compact />
          </div>
        }
      >
        <StudioInner />
      </Suspense>
    </div>
  );
}

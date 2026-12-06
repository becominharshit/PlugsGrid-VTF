"use client";

import { useEffect, useState } from "react";

interface PulseMatrixLoaderProps {
  label?: string;
  compact?: boolean;
  className?: string;
}

/**
 * 7x7 warm-amber LED dot-matrix frames:
 * 0 = unlit (#261205), 1 = dim amber (#6B2A04), 2 = neon amber (#FF6B00),
 * 3 = gold (#FFB84D), 4 = hot gold core (#FFF3C4).
 */
const MATRIX_FRAMES: readonly (readonly (readonly number[])[])[] = [
  // Frame 0: Tight center ignition
  [
    [0, 0, 0, 0, 0, 0, 0],
    [0, 0, 0, 0, 0, 0, 0],
    [0, 0, 1, 2, 1, 0, 0],
    [0, 0, 2, 4, 2, 0, 0],
    [0, 0, 1, 2, 1, 0, 0],
    [0, 0, 0, 0, 0, 0, 0],
    [0, 0, 0, 0, 0, 0, 0],
  ],
  // Frame 1: Inner ring expansion
  [
    [0, 0, 0, 0, 0, 0, 0],
    [0, 0, 1, 2, 1, 0, 0],
    [0, 1, 3, 4, 3, 1, 0],
    [0, 2, 4, 2, 4, 2, 0],
    [0, 1, 3, 4, 3, 1, 0],
    [0, 0, 1, 2, 1, 0, 0],
    [0, 0, 0, 0, 0, 0, 0],
  ],
  // Frame 2: Hollow radiant square ring
  [
    [0, 0, 1, 2, 1, 0, 0],
    [0, 2, 3, 4, 3, 2, 0],
    [1, 3, 1, 0, 1, 3, 1],
    [2, 4, 0, 0, 0, 4, 2],
    [1, 3, 1, 0, 1, 3, 1],
    [0, 2, 3, 4, 3, 2, 0],
    [0, 0, 1, 2, 1, 0, 0],
  ],
  // Frame 3: Outer perimeter pulse
  [
    [0, 1, 2, 3, 2, 1, 0],
    [1, 3, 1, 0, 1, 3, 1],
    [2, 1, 0, 0, 0, 1, 2],
    [3, 0, 0, 1, 0, 0, 3],
    [2, 1, 0, 0, 0, 1, 2],
    [1, 3, 1, 0, 1, 3, 1],
    [0, 1, 2, 3, 2, 1, 0],
  ],
  // Frame 4: Telemetry diagonal sweep A
  [
    [2, 3, 1, 0, 0, 0, 0],
    [1, 4, 3, 1, 0, 0, 0],
    [0, 2, 4, 3, 1, 0, 0],
    [0, 0, 2, 4, 3, 1, 0],
    [0, 0, 0, 2, 3, 2, 0],
    [0, 0, 0, 0, 1, 2, 1],
    [0, 0, 0, 0, 0, 1, 0],
  ],
  // Frame 5: Telemetry crossing sweep B
  [
    [0, 0, 0, 0, 1, 2, 0],
    [0, 0, 0, 1, 3, 4, 1],
    [0, 0, 1, 3, 4, 2, 0],
    [0, 1, 3, 4, 2, 0, 0],
    [1, 3, 4, 2, 0, 0, 0],
    [0, 2, 1, 0, 0, 0, 0],
    [0, 0, 0, 0, 0, 0, 0],
  ],
  // Frame 6: Waveform crest
  [
    [0, 0, 0, 2, 0, 0, 0],
    [0, 0, 2, 4, 2, 0, 0],
    [0, 1, 3, 3, 1, 1, 0],
    [1, 3, 1, 2, 2, 3, 1],
    [0, 0, 0, 1, 4, 1, 0],
    [0, 0, 0, 0, 2, 0, 0],
    [0, 0, 0, 0, 0, 0, 0],
  ],
  // Frame 7: Contraction to core
  [
    [0, 0, 0, 0, 0, 0, 0],
    [0, 1, 2, 2, 2, 1, 0],
    [0, 2, 3, 4, 3, 2, 0],
    [0, 2, 4, 4, 4, 2, 0],
    [0, 2, 3, 4, 3, 2, 0],
    [0, 1, 2, 2, 2, 1, 0],
    [0, 0, 0, 0, 0, 0, 0],
  ],
];

const LEVEL_STYLES: Record<
  number,
  { backgroundColor: string; boxShadow: string }
> = {
  0: { backgroundColor: "#261205", boxShadow: "none" },
  1: { backgroundColor: "#6B2A04", boxShadow: "none" },
  2: {
    backgroundColor: "#FF6B00",
    boxShadow: "0 0 6px rgba(255, 107, 0, 0.7)",
  },
  3: {
    backgroundColor: "#FFB84D",
    boxShadow: "0 0 8px rgba(255, 184, 77, 0.85)",
  },
  4: {
    backgroundColor: "#FFF3C4",
    boxShadow: "0 0 10px rgba(255, 243, 196, 0.95)",
  },
};

export function PulseMatrixLoader({
  label = "Generating...",
  compact = false,
  className = "",
}: PulseMatrixLoaderProps) {
  const [frameIndex, setFrameIndex] = useState<number>(0);

  useEffect(() => {
    if (
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      setFrameIndex(2);
      return;
    }

    const timer = window.setInterval(() => {
      setFrameIndex((prev) => (prev + 1) % MATRIX_FRAMES.length);
    }, 170);

    return () => window.clearInterval(timer);
  }, []);

  const grid = MATRIX_FRAMES[frameIndex];
  const dotSizeClass = compact ? "w-[3.5px] h-[3.5px]" : "w-[4.5px] h-[4.5px]";
  const gapClass = compact ? "gap-[2px]" : "gap-[2.5px]";

  return (
    <div
      role="status"
      aria-live="polite"
      className={`inline-flex items-center ${
        compact ? "gap-3 px-4 py-2.5 rounded-xl" : "gap-4 px-5 py-3.5 rounded-2xl"
      } bg-[#060607] border border-[#1F1F22] shadow-[0_0_28px_rgba(255,107,0,0.08)] ${className}`}
    >
      <div
        className={`grid grid-cols-7 ${gapClass} shrink-0`}
        aria-hidden="true"
      >
        {grid.flatMap((row, rIdx) =>
          row.map((level, cIdx) => {
            const style = LEVEL_STYLES[level] ?? LEVEL_STYLES[0];
            return (
              <span
                key={`${rIdx}-${cIdx}`}
                className={`${dotSizeClass} rounded-[1.5px] transition-colors duration-150`}
                style={style}
              />
            );
          })
        )}
      </div>

      <span
        className={`font-display font-medium tracking-tight solar-shimmer-text whitespace-nowrap ${
          compact ? "text-sm" : "text-base"
        }`}
      >
        {label}
      </span>
    </div>
  );
}

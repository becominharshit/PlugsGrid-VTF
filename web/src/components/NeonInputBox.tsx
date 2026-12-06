"use client";

import { useEffect, useRef, useState } from "react";

interface NeonInputBoxProps {
  children: React.ReactNode;
  active?: boolean;
  className?: string;
}

/**
 * Strictly Solar-Neon palette for the bottom-edge LED pixel-wave:
 * Amber (#FF6B00), Warm Gold (#FFB84D), Hot Core (#FFF3C4), Crimson (#FF2E54), Emerald (#00E599).
 * Zero purple, indigo, violet, or blue hues.
 */
const SOLAR_STOPS: ReadonlyArray<readonly [number, number, number]> = [
  [255, 107, 0], // #FF6B00 amber
  [255, 184, 77], // #FFB84D gold
  [255, 46, 84], // #FF2E54 crimson
  [255, 149, 0], // #FF9500 warm amber
  [0, 229, 153], // #00E599 verified emerald
  [255, 184, 77], // #FFB84D gold
];

function sampleSolarColor(t: number): [number, number, number] {
  const clamped = ((t % 1) + 1) % 1;
  const scaled = clamped * (SOLAR_STOPS.length - 1);
  const idx = Math.floor(scaled);
  const frac = scaled - idx;
  const a = SOLAR_STOPS[idx];
  const b = SOLAR_STOPS[Math.min(idx + 1, SOLAR_STOPS.length - 1)];
  return [
    Math.round(a[0] + (b[0] - a[0]) * frac),
    Math.round(a[1] + (b[1] - a[1]) * frac),
    Math.round(a[2] + (b[2] - a[2]) * frac),
  ];
}

export function NeonInputBox({
  children,
  active = false,
  className = "",
}: NeonInputBoxProps) {
  const [focused, setFocused] = useState<boolean>(false);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const isEnergized = active || focused;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const reducedMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    ).matches;

    let rafId = 0;
    let phase = 0;

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.max(1, Math.floor(rect.width * dpr));
      canvas.height = Math.max(1, Math.floor(rect.height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    window.addEventListener("resize", resize);

    const drawFrame = () => {
      const width = canvas.clientWidth;
      const height = canvas.clientHeight;
      ctx.clearRect(0, 0, width, height);

      const dotPitch = 4.5;
      const dotSize = 2.2;
      const cols = Math.floor(width / dotPitch);
      const maxRows = Math.floor(height / dotPitch);

      const energy = isEnergized ? 1.0 : 0.42;

      for (let c = 0; c < cols; c++) {
        const nx = c / Math.max(1, cols - 1);
        // Bell envelope so the pixel wave peaks gracefully toward the center
        const envelope = Math.pow(Math.sin(nx * Math.PI), 1.15);

        const wave1 = Math.sin(nx * 7.2 - phase * 2.1) * 0.5 + 0.5;
        const wave2 = Math.sin(nx * 14.5 + phase * 1.45) * 0.5 + 0.5;
        const wave3 = Math.cos(nx * 4.1 - phase * 0.9) * 0.5 + 0.5;

        const combined =
          (wave1 * 0.48 + wave2 * 0.32 + wave3 * 0.2) * envelope * energy;
        const activeRows = Math.max(
          envelope > 0.14 ? 1 : 0,
          Math.round(combined * maxRows)
        );

        const [r, g, b] = sampleSolarColor(nx + phase * 0.08);

        for (let row = 0; row < activeRows; row++) {
          const y = height - (row + 1) * dotPitch + 1.5;
          const x = c * dotPitch + 1;
          const heightRatio = row / Math.max(1, activeRows);

          // Hot gold core near the bottom edge, fading softly toward the crest
          const isBottomCore = row === 0 && activeRows >= 3 && isEnergized;
          const alpha =
            (1 - heightRatio * 0.72) * (isEnergized ? 0.95 : 0.62) * envelope;

          if (isBottomCore) {
            ctx.fillStyle = `rgba(255, 243, 196, ${Math.min(1, alpha + 0.15)})`;
          } else {
            ctx.fillStyle = `rgba(${r}, ${g}, ${b}, ${alpha.toFixed(3)})`;
          }
          ctx.fillRect(x, y, dotSize, dotSize);
        }
      }

      if (!reducedMotion) {
        phase += isEnergized ? 0.032 : 0.014;
        rafId = window.requestAnimationFrame(drawFrame);
      }
    };

    drawFrame();

    return () => {
      window.removeEventListener("resize", resize);
      if (rafId) {
        window.cancelAnimationFrame(rafId);
      }
    };
  }, [isEnergized]);

  return (
    <div
      onFocusCapture={() => setFocused(true)}
      onBlurCapture={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
          setFocused(false);
        }
      }}
      className={`relative overflow-hidden rounded-2xl bg-[#0A0A0A] border transition-colors duration-200 ${
        isEnergized
          ? "border-[#FF6B00]/55 shadow-[0_0_32px_rgba(255,107,0,0.12)]"
          : "border-[#1F1F22] hover:border-[#2E2E33]"
      } ${className}`}
    >
      <div className="relative z-10 px-4 pt-3.5 pb-6">{children}</div>

      <canvas
        ref={canvasRef}
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 w-full h-7 opacity-95"
      />
    </div>
  );
}

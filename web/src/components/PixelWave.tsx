"use client";

import { useEffect, useRef } from "react";

const COLORS = ["#ff6b20", "#ffa83d", "#ffd477", "#ffeabb", "#ffb23d", "#ef641b"];
const DOT_PITCH = 4;
const INTRO_DURATION = 4400;

export function PixelWave({
  active = false,
  intro = false,
  className = "",
}: {
  active?: boolean;
  intro?: boolean;
  className?: string;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const context = canvas?.getContext("2d");
    if (!canvas || !context) return;

    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const panel = intro ? canvas.parentElement : null;
    let introStarted: number | null = null;
    let frame = 0;
    let lastDraw = 0;
    let visible = false;
    let width = 0;
    let height = 0;

    function draw(time: number, energy: number) {
      if (!context) return;
      context.clearRect(0, 0, width, height);
      const columns = Math.ceil(width / DOT_PITCH);
      const center = 0.5 + Math.sin(time * 1.22) * 0.36;
      const secondCenter = 0.5 + Math.sin(time * 0.82 + 2.1) * 0.39;
      const rows = Math.ceil(height / DOT_PITCH);

      for (let column = 0; column < columns; column++) {
        const x = column * DOT_PITCH;
        const position = x / width;
        const edge = Math.min(position * 7, (1 - position) * 7, 1);
        const crest = Math.exp(-(((position - center) / 0.22) ** 2));
        const ripple = Math.exp(-(((position - secondCenter) / 0.16) ** 2));
        const grain = 0.78 + Math.sin(column * 1.81 + time * 4.5) * 0.22;
        const amplitude = (0.8 + 5 * crest + 1.5 * ripple) * edge * energy;
        const hue = Math.floor((position * 1.3 + time * 0.13) * COLORS.length) % COLORS.length;

        for (let row = 0; row < rows && row < amplitude; row++) {
          const light = Math.min(1, amplitude - row) * grain * edge;
          context.globalAlpha = light * (row === 0 ? 0.88 : 0.7 / (row + 0.5));
          context.fillStyle = row === 0 && crest > 0.68 ? "#fff1cb" : COLORS[hue];
          context.fillRect(x, height - row * DOT_PITCH - 2, row === 0 ? 2.4 : 1.8, 1.7);
        }
      }
    }

    function tick(now: number) {
      frame = 0;
      if (introStarted === null && intro && visible && !document.hidden) introStarted = now;
      const remaining = introStarted === null ? 0 : INTRO_DURATION - (now - introStarted);
      const moving = visible && !motion.matches && !document.hidden && (active || remaining > 0);
      if (moving && now - lastDraw < 1000 / 30) {
        frame = requestAnimationFrame(tick);
        return;
      }

      lastDraw = now;
      const energy = active ? 1 : intro ? 0.34 + Math.max(0, Math.min(1, remaining / 700)) * 0.66 : 0.25;
      draw(moving ? now / 1000 : 0.8, motion.matches ? (active || intro ? 0.52 : 0.22) : energy);
      if (moving) frame = requestAnimationFrame(tick);
    }

    function refresh() {
      cancelAnimationFrame(frame);
      lastDraw = 0;
      tick(performance.now());
    }

    function replay() {
      if (motion.matches) return;
      introStarted = performance.now();
      refresh();
    }

    const resize = new ResizeObserver(([entry]) => {
      if (!canvas || !context) return;
      ({ width, height } = entry.contentRect);
      const scale = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.max(1, Math.round(width * scale));
      canvas.height = Math.max(1, Math.round(height * scale));
      context.setTransform(scale, 0, 0, scale, 0, 0);
      refresh();
    });
    const intersection = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      refresh();
    });

    resize.observe(canvas);
    intersection.observe(canvas);
    panel?.addEventListener("pointerenter", replay);
    panel?.addEventListener("focusin", replay);
    motion.addEventListener("change", refresh);
    document.addEventListener("visibilitychange", refresh);

    return () => {
      cancelAnimationFrame(frame);
      resize.disconnect();
      intersection.disconnect();
      panel?.removeEventListener("pointerenter", replay);
      panel?.removeEventListener("focusin", replay);
      motion.removeEventListener("change", refresh);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [active, intro]);

  return <canvas ref={canvasRef} aria-hidden="true" className={`pixel-wave ${className}`} />;
}

"use client";

interface PulseGridLogoProps {
  collapsed?: boolean;
  size?: "sm" | "md";
}

/** 7x7 LED matrix pulse waveform pattern (0=unlit, 1=amber, 2=gold, 3=hot core). */
const LOGO_MATRIX: readonly (readonly number[])[] = [
  [0, 0, 0, 1, 0, 0, 0],
  [0, 0, 1, 2, 1, 0, 0],
  [0, 1, 2, 3, 0, 1, 0],
  [1, 2, 0, 2, 1, 2, 1],
  [0, 0, 0, 1, 3, 0, 0],
  [0, 0, 0, 0, 1, 0, 0],
  [0, 0, 0, 0, 0, 0, 0],
];

const DOT_FILLS: Record<number, string> = {
  0: "#261205",
  1: "#FF6B00",
  2: "#FFB84D",
  3: "#FFF3C4",
};

export function PulseGridLogo({
  collapsed = false,
  size = "md",
}: PulseGridLogoProps) {
  const iconPx = size === "sm" ? 26 : 30;

  return (
    <span className="inline-flex items-center gap-2.5 select-none whitespace-nowrap shrink-0">
      <svg
        width={iconPx}
        height={iconPx}
        viewBox="0 0 42 42"
        fill="none"
        aria-hidden="true"
        className="shrink-0"
      >
        <rect
          width="42"
          height="42"
          rx="9"
          fill="#09090B"
          stroke="#1F1F22"
          strokeWidth="1.25"
        />
        <g transform="translate(5.5, 5.5)">
          {LOGO_MATRIX.map((row, rIdx) =>
            row.map((level, cIdx) => (
              <rect
                key={`${rIdx}-${cIdx}`}
                x={cIdx * 4.55}
                y={rIdx * 4.55}
                width="3.2"
                height="3.2"
                rx="0.75"
                fill={DOT_FILLS[level] ?? "#261205"}
              />
            ))
          )}
        </g>
      </svg>

      {!collapsed && (
        <span className="font-display font-bold tracking-tight text-[#FAFAFA] text-base leading-none">
          PulseGrid <span className="text-[#FF9500]">VTF</span>
        </span>
      )}
    </span>
  );
}

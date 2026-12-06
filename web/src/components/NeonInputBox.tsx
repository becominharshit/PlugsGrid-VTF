"use client";

import { useState } from "react";
import { PixelWave } from "@/components/PixelWave";

export function NeonInputBox({
  children,
  active = false,
  hideIdleWave = false,
}: {
  children: React.ReactNode;
  active?: boolean;
  hideIdleWave?: boolean;
}) {
  const [focused, setFocused] = useState(false);

  return (
    <div
      onFocus={() => setFocused(true)}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setFocused(false);
      }}
      className="group neon-input shining-border-card shining-border-subtle overflow-hidden rounded-xl"
      data-active={active || focused}
    >
      <div className="relative z-10 px-3 pb-3.5 pt-2.5">{children}</div>
      <PixelWave
        active={active || focused}
        className={
          hideIdleWave && !active
            ? "opacity-0 group-focus-within:opacity-100 transition-opacity"
            : ""
        }
      />
    </div>
  );
}

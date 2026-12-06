"use client";

import { useState } from "react";
import { PixelWave } from "@/components/PixelWave";

export function NeonInputBox({
  children,
  active = false,
}: {
  children: React.ReactNode;
  active?: boolean;
}) {
  const [focused, setFocused] = useState(false);

  return (
    <div
      onFocus={() => setFocused(true)}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setFocused(false);
      }}
      className="neon-input shining-border-card shining-border-subtle overflow-hidden rounded-xl"
      data-active={active || focused}
    >
      <div className="relative z-10 px-3 pb-3.5 pt-2.5">{children}</div>
      <PixelWave active={active || focused} />
    </div>
  );
}

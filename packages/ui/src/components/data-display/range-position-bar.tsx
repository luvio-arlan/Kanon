"use client";

import { cn } from "../../lib/cn";

export interface RangePositionBarProps {
  positionPct: number;
  lowLabel?: string;
  highLabel?: string;
  tone?: "coral" | "pass" | "ink";
  className?: string;
}

const TONE_DOT = { coral: "bg-accent-coral", pass: "bg-status-pass", ink: "bg-ink-primary" };
const TONE_FILL = {
  coral: "bg-accent-coral/45",
  pass: "bg-status-pass/45",
  ink: "bg-ink-primary/35",
};

export function RangePositionBar({
  positionPct,
  lowLabel,
  highLabel,
  tone = "coral",
  className,
}: RangePositionBarProps) {
  const clamped = Math.min(100, Math.max(0, positionPct));
  const insetPct = clamped * 0.94 + 3;

  return (
    <div
      role="img"
      aria-label={`当前区间位置 ${Math.round(clamped)}%`}
      className={cn("w-full", className)}
    >
      <div className="relative h-1.5 w-full rounded-pill bg-muted shadow-input">
        <div
          className={cn(
            "absolute inset-y-0 left-0 rounded-pill transition-[width] duration-500 ease-[var(--ease-kanon)] motion-reduce:transition-none",
            TONE_FILL[tone],
          )}
          style={{ width: `${clamped}%` }}
        />
        <div
          className={cn(
            "absolute top-1/2 h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-pill shadow-button ring-2 ring-surface transition-[left] duration-500 ease-[var(--ease-kanon)] motion-reduce:transition-none",
            TONE_DOT[tone],
          )}
          style={{ left: `${insetPct}%` }}
        />
      </div>
      {lowLabel || highLabel ? (
        <div className="mt-1 flex items-center justify-between font-figure text-xs text-ink-muted tabular-nums">
          <span>{lowLabel ?? ""}</span>
          <span>{highLabel ?? ""}</span>
        </div>
      ) : null}
    </div>
  );
}

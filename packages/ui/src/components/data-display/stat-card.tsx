"use client";

import type { ReactNode } from "react";
import { cn } from "../../lib/cn";

export type StatDeltaTone = "pass" | "warn" | "fail" | "coral" | "neutral";

const DELTA_PILL_TONE: Record<StatDeltaTone, string> = {
  pass: "bg-status-pass-soft text-status-pass",
  warn: "bg-status-warn-soft text-status-warn",
  fail: "bg-status-fail-soft text-status-fail",
  coral: "bg-accent-coral-soft text-accent-coral",
  neutral: "bg-muted text-ink-secondary",
};

export interface StatCardProps {
  label: string;
  value: ReactNode;
  icon?: ReactNode;
  caption?: ReactNode;
  delta?: ReactNode;
  deltaTone?: StatDeltaTone;
  size?: "md" | "compact";
  onClick?: () => void;
  className?: string;
}

function StatFooterBand({
  caption,
  delta,
  deltaTone = "neutral",
  compact = false,
}: {
  caption?: ReactNode;
  delta?: ReactNode;
  deltaTone?: StatDeltaTone;
  compact?: boolean;
}) {
  if (!caption && !delta) return null;
  return (
    <span
      className={cn(
        "mt-auto flex items-center justify-between gap-2 border-t border-hairline",
        compact ? "px-4 py-2.5" : "px-5 py-3",
      )}
    >
      <span className="min-w-0 truncate text-xs text-ink-muted">{caption}</span>
      {delta ? (
        <span
          className={cn(
            "inline-flex shrink-0 items-center whitespace-nowrap rounded-badge px-2 py-0.5 font-figure text-xs font-medium tabular-nums",
            DELTA_PILL_TONE[deltaTone],
          )}
        >
          {delta}
        </span>
      ) : null}
    </span>
  );
}

function StatCardBody(
  p: Pick<StatCardProps, "label" | "value" | "icon" | "caption" | "delta" | "deltaTone"> & {
    compact: boolean;
  },
) {
  return (
    <>
      <span
        className={cn(
          "flex items-center justify-between gap-2",
          p.compact ? "px-4 pt-3.5" : "px-5 pt-4",
        )}
      >
        <span className="truncate text-xs font-medium text-ink-secondary sm:text-sm">
          {p.label}
        </span>
        {p.icon ? (
          <span aria-hidden="true" className="shrink-0 text-ink-muted">
            {p.icon}
          </span>
        ) : null}
      </span>
      <span
        className={cn(
          "block font-figure font-light leading-none tracking-[-0.04em] text-ink-primary tabular-nums",
          p.compact ? "px-4 pb-3.5 pt-2.5 text-2xl" : "px-5 pb-4 pt-3 text-display",
        )}
      >
        <span className="flex h-[1em] items-center whitespace-nowrap">{p.value}</span>
      </span>
      <StatFooterBand
        caption={p.caption}
        delta={p.delta}
        deltaTone={p.deltaTone}
        compact={p.compact}
      />
    </>
  );
}

export function StatCard({
  label,
  value,
  icon,
  caption,
  delta,
  deltaTone = "neutral",
  size = "md",
  onClick,
  className,
}: StatCardProps) {
  const shellClass = cn(
    "kanon-surface-specular flex min-w-0 flex-col rounded-card border border-hairline bg-surface transition-[background-color,border-color,box-shadow,transform] duration-200 ease-[var(--ease-kanon)] motion-reduce:transition-none",
    onClick &&
      "cursor-pointer text-left hover:-translate-y-[1.5px] hover:border-strong hover:shadow-card-hover active:translate-y-0 active:bg-canvas/45 active:border-strong motion-reduce:hover:translate-y-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent-coral",
    className,
  );
  const content = (
    <StatCardBody
      label={label}
      value={value}
      icon={icon}
      caption={caption}
      delta={delta}
      deltaTone={deltaTone}
      compact={size === "compact"}
    />
  );
  if (onClick) {
    return (
      <button type="button" onClick={onClick} className={shellClass}>
        {content}
      </button>
    );
  }
  return <section className={shellClass}>{content}</section>;
}

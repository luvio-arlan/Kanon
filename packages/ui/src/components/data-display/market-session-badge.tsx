"use client";

import { cn } from "../../lib/cn";

export type MarketSessionKind = "PRE" | "REGULAR" | "POST" | "CLOSED";

export interface MarketSessionBadgeProps {
  session: MarketSessionKind;
  compact?: boolean;
  note?: string | null;
  className?: string;
}

const SESSION_META: Record<
  MarketSessionKind,
  { label: string; short: string; dotClass: string; pulse: boolean }
> = {
  PRE: {
    label: "盘前交易",
    short: "盘前",
    dotClass: "bg-status-warn",
    pulse: true,
  },
  REGULAR: {
    label: "常规时段报价",
    short: "盘中",
    dotClass: "bg-status-pass",
    pulse: true,
  },
  POST: {
    label: "盘后交易",
    short: "盘后",
    dotClass: "bg-status-warn",
    pulse: true,
  },
  CLOSED: {
    label: "休市参考",
    short: "休市",
    dotClass: "bg-ink-muted",
    pulse: false,
  },
};

export function MarketSessionBadge({
  session,
  compact = false,
  note = null,
  className,
}: MarketSessionBadgeProps) {
  const meta = SESSION_META[session];
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-badge border border-hairline bg-muted/70 px-2 py-1 font-figure text-xs font-medium leading-[1.15] text-ink-secondary tabular-nums",
        className,
      )}
    >
      <span
        aria-hidden="true"
        className={cn("h-1.5 w-1.5 rounded-pill", meta.dotClass, meta.pulse && "kanon-session-dot")}
      />
      <span>
        {compact ? meta.short : meta.label}
        {note ? ` · ${note}` : null}
      </span>
    </span>
  );
}

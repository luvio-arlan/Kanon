"use client";

import type { BacktestRunSummary } from "@kanon/core";
import { cn } from "@kanon/ui";
import { CompanyMark } from "@/shared/components/company/company-mark";
import { STRATEGY_TABS } from "../lib/lab-defaults";

const KIND_LABEL = new Map<string, string>(STRATEGY_TABS.map((t) => [t.id, t.label]));

export function RunHistory(p: {
  runs: readonly BacktestRunSummary[];
  activeId: string | null;
  onOpen: (id: string) => void;
}) {
  if (p.runs.length === 0) return null;
  return (
    <section aria-label="回测记录" className="space-y-0.5 border-t border-hairline pt-4">
      <h2 className="px-1 pb-1.5 text-xs font-medium text-ink-muted">回测记录</h2>
      {p.runs.slice(0, 12).map((r) => {
        const active = r.id === p.activeId;
        return (
          <button
            key={r.id}
            type="button"
            aria-current={active || undefined}
            onClick={() => p.onOpen(r.id)}
            className={cn(
              "flex w-full cursor-pointer items-center justify-between gap-3 rounded-control border px-3 py-2 text-left text-sm transition-[color,background-color,border-color,box-shadow,opacity,transform] duration-150 ease-[var(--ease-kanon)]",
              active
                ? "border-transparent bg-surface text-ink-primary shadow-pill-active"
                : "border-transparent text-ink-secondary hover:bg-surface/60 hover:text-ink-primary",
            )}
          >
            <span className="flex min-w-0 items-center gap-2 truncate">
              <CompanyMark ticker={r.ticker} size={22} />
              <span className="truncate">
                <span className="font-mono font-medium">{r.ticker}</span> ·{" "}
                {KIND_LABEL.get(r.strategyKind) ?? r.strategyKind}
              </span>
            </span>
            <span className="font-figure text-xs tabular-nums text-ink-muted">
              {r.sharpe === null ? "—" : r.sharpe.toFixed(2)}
            </span>
          </button>
        );
      })}
    </section>
  );
}

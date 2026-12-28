"use client";

import type { ThesisDetail } from "@kanon/core";
import { Input } from "@kanon/ui";
import { numberFieldValue } from "@/shared/lib/input-values";
import type { RebalancePreviewRequest } from "../../lib/portfolio-w2-api";

export interface LegDraft {
  ticker: string;
  weightPct: string;
}

export function buildTrades(
  trim: LegDraft,
  add: LegDraft,
): RebalancePreviewRequest["trades"] | null {
  const trades: RebalancePreviewRequest["trades"] = [];
  const trimTicker = trim.ticker.trim().toUpperCase();
  const trimPct = numberFieldValue(trim.weightPct);
  if (trimTicker && !(trimPct > 0 && trimPct <= 100)) return null;
  if (trimTicker) {
    trades.push({ ticker: trimTicker, side: "trim", deltaWeightPct: trimPct });
  }
  const addTicker = add.ticker.trim().toUpperCase();
  const addPct = numberFieldValue(add.weightPct);
  if (addTicker && !(addPct > 0 && addPct <= 100)) return null;
  if (addTicker) {
    trades.push({ ticker: addTicker, side: "add", deltaWeightPct: addPct });
  }
  return trades.length > 0 ? trades : null;
}

export function LegInputRow(p: {
  idPrefix: string;
  label: string;
  draft: LegDraft;
  onChange: (next: LegDraft) => void;
}) {
  return (
    <div className="grid grid-cols-[84px_minmax(0,1fr)_116px] items-center gap-2.5">
      <label htmlFor={`${p.idPrefix}-ticker`} className="text-xs font-medium text-ink-secondary">
        {p.label}
      </label>
      <Input
        id={`${p.idPrefix}-ticker`}
        value={p.draft.ticker}
        onChange={(e) => p.onChange({ ...p.draft, ticker: e.target.value.toUpperCase() })}
        placeholder="如 AAPL / 0700.HK"
        className="h-8 font-mono text-xs uppercase"
      />
      <Input
        id={`${p.idPrefix}-weight`}
        aria-label={`${p.label}目标权重百分比`}
        type="text"
        inputMode="decimal"
        min={0.1}
        max={100}
        step={0.5}
        value={p.draft.weightPct}
        onChange={(e) => p.onChange({ ...p.draft, weightPct: e.target.value })}
        placeholder="权重 %"
        className="h-8 font-figure text-xs tabular-nums"
      />
    </div>
  );
}

export function QuickTickerPills({
  theses,
  onPickTrim,
  onPickAdd,
}: {
  theses: readonly ThesisDetail[];
  onPickTrim: (ticker: string) => void;
  onPickAdd: (ticker: string) => void;
}) {
  const candidates = theses.slice(0, 8);
  if (candidates.length === 0) return null;
  return (
    <div className="flex flex-wrap items-center gap-1.5 text-xs">
      <span className="text-ink-muted">快捷填入：</span>
      {candidates.map((t) => {
        const held = t.currentWeightPct > 0;
        return (
          <button
            key={t.id}
            type="button"
            onClick={() => (held ? onPickTrim(t.ticker) : onPickAdd(t.ticker))}
            className="cursor-pointer rounded-pill border border-hairline bg-surface px-2.5 py-0.5 font-mono text-xs text-ink-secondary transition-[border-color,background-color,color,box-shadow] duration-150 ease-[var(--ease-kanon)] hover:border-strong hover:text-ink-primary hover:shadow-button active:bg-muted"
          >
            {held ? "减" : "加"} {t.ticker}
          </button>
        );
      })}
    </div>
  );
}

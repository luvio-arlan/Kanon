"use client";

import { shortCompanyName, type ThesisDetail } from "@kanon/core";
import { Input } from "@kanon/ui";
import { CompanyMark } from "@/shared/components/company/company-mark";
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
  weightLabel: string;
  draft: LegDraft;
  onChange: (next: LegDraft) => void;
}) {
  const labelClass = "mb-1.5 block text-xs font-medium text-ink-secondary";
  return (
    <div className="grid grid-cols-[minmax(0,1fr)_144px] gap-3">
      <div>
        <label htmlFor={`${p.idPrefix}-ticker`} className={labelClass}>
          {p.label}
        </label>
        <Input
          id={`${p.idPrefix}-ticker`}
          value={p.draft.ticker}
          autoComplete="off"
          spellCheck={false}
          onChange={(e) => p.onChange({ ...p.draft, ticker: e.target.value.toUpperCase() })}
          placeholder="代码，如 AAPL"
        />
      </div>
      <div>
        <label htmlFor={`${p.idPrefix}-weight`} className={labelClass}>
          {p.weightLabel}
        </label>
        <Input
          id={`${p.idPrefix}-weight`}
          inputMode="decimal"
          autoComplete="off"
          value={p.draft.weightPct}
          onChange={(e) => p.onChange({ ...p.draft, weightPct: e.target.value })}
          placeholder="如 3"
          className="font-figure tabular-nums"
        />
      </div>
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
    <div className="flex flex-wrap items-center gap-2 text-xs">
      <span className="text-ink-muted">快捷填入</span>
      {candidates.map((t) => {
        const held = t.currentWeightPct > 0;
        return (
          <button
            key={t.id}
            type="button"
            onClick={() => (held ? onPickTrim(t.ticker) : onPickAdd(t.ticker))}
            className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-control border border-hairline bg-surface pl-1.5 pr-2.5 text-xs text-ink-secondary transition-[border-color,background-color,color,box-shadow] duration-150 ease-[var(--ease-kanon)] hover:border-strong hover:text-ink-primary hover:shadow-button active:bg-muted"
          >
            <CompanyMark ticker={t.ticker} size={20} />
            {held ? "减" : "加"}
            {shortCompanyName(t.companyName)}
          </button>
        );
      })}
    </div>
  );
}

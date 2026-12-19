"use client";

import { calculatePriceMarkerPosition, type ValuationScenarioSummary } from "@kanon/core";
import { formatMoney } from "@kanon/ui";
import { ScenarioOrderWarning } from "@/shared/components/valuation-signals";

function formatCompactPrice(value: number, currency: string): string {
  return formatMoney(value, currency, { maximumFractionDigits: Number.isInteger(value) ? 0 : 1 });
}

function ScenarioRangeLegend(p: { valuation: ValuationScenarioSummary; currency: string }) {
  return (
    <div className="mt-3 flex items-center justify-between font-mono text-xs tabular-nums">
      <span className="text-ink-muted">
        悲观 {formatCompactPrice(p.valuation.bear.targetPrice, p.currency)}
      </span>
      <span className="inline-flex items-center gap-1.5 font-medium text-accent-coral">
        <span aria-hidden="true" className="h-1.5 w-1.5 rounded-pill bg-accent-coral" />
        现价 {formatCompactPrice(p.valuation.currentPrice, p.currency)}
      </span>
      <span className="text-ink-muted">
        乐观 {formatCompactPrice(p.valuation.bull.targetPrice, p.currency)}
      </span>
    </div>
  );
}

export function ScenarioRangeRail(p: {
  valuation: ValuationScenarioSummary;
  currency: string;
  hurdle15: number | null;
  belowHurdle: boolean;
}) {
  const { valuation, currency, hurdle15, belowHurdle } = p;
  const pct = (v: number) =>
    calculatePriceMarkerPosition(v, valuation.bear.targetPrice, valuation.bull.targetPrice);
  const curPos = pct(valuation.currentPrice);
  const basePos = pct(valuation.base.targetPrice);
  const hurdlePos = hurdle15 === null ? null : pct(hurdle15);
  if (curPos === null || basePos === null) return <ScenarioOrderWarning />;

  return (
    <div className="mt-5">
      <div className="relative h-1.5 w-full rounded-pill bg-muted shadow-input">
        <div
          className={`absolute inset-y-0 rounded-pill transition-[left,width] duration-500 ease-[var(--ease-kanon)] motion-reduce:transition-none ${
            belowHurdle ? "bg-status-pass/35" : "bg-ink-primary/18"
          }`}
          style={{ left: `${Math.min(curPos, basePos)}%`, width: `${Math.abs(basePos - curPos)}%` }}
        />
        {hurdlePos !== null ? (
          <div
            className="absolute top-1/2 h-3 w-[2px] -translate-x-1/2 -translate-y-1/2 rounded-pill bg-status-pass/75 transition-[left] duration-500 ease-[var(--ease-kanon)] motion-reduce:transition-none"
            style={{ left: `${hurdlePos}%` }}
            aria-hidden="true"
          />
        ) : null}
        <div
          className="absolute top-1/2 h-3.5 w-[2px] -translate-x-1/2 -translate-y-1/2 rounded-pill bg-ink-primary/45 transition-[left] duration-500 ease-[var(--ease-kanon)] motion-reduce:transition-none"
          style={{ left: `${basePos}%` }}
          aria-hidden="true"
        />
        <div
          className="absolute top-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-pill bg-accent-coral shadow-button ring-4 ring-surface transition-[left] duration-500 ease-[var(--ease-kanon)] motion-reduce:transition-none"
          style={{ left: `${curPos}%` }}
          aria-hidden="true"
        />
      </div>
      <ScenarioRangeLegend valuation={valuation} currency={currency} />
    </div>
  );
}

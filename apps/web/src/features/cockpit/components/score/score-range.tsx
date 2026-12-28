"use client";

import {
  placeOnScenarioAxis,
  type ScenarioAxis,
  type ScenarioAxisRow,
  type ValuationScenarioSummary,
} from "@kanon/core";
import { cn, formatMoney } from "@kanon/ui";
import { IconChevronLeft, IconChevronRight } from "@tabler/icons-react";

const LABEL_GAP = "3.25rem";
export const SCORE_PLOT_INSET = "absolute inset-y-0 left-16 right-16";

function compactMoney(value: number, currency: string): string {
  return formatMoney(value, currency, { maximumFractionDigits: value >= 100 ? 0 : 1 });
}

export function ScoreGuides({ axis }: { axis: ScenarioAxis }) {
  return (
    <>
      {axis.ticks.map((tick) => (
        <span
          key={tick.pct}
          className={cn(
            "absolute inset-y-0 w-px -translate-x-1/2",
            tick.pct === 0 ? "kanon-axis-line bg-accent-coral" : "bg-hairline",
          )}
          style={{ left: `${tick.positionPct}%` }}
        />
      ))}
    </>
  );
}

function OutsideConnector({ row }: { row: ScenarioAxisRow }) {
  if (row.bear <= 50 && row.bull >= 50) return null;
  const style =
    row.bull < 50
      ? { left: `calc(${row.bull}% + ${LABEL_GAP})`, right: "50%" }
      : { left: "50%", right: `calc(${100 - row.bear}% + ${LABEL_GAP})` };
  return (
    <span
      className="absolute top-1/2 h-0 border-t border-dashed border-status-fail/60"
      style={style}
    />
  );
}

function RangeBar({ row }: { row: ScenarioAxisRow }) {
  return (
    <>
      <OutsideConnector row={row} />
      <span
        className="kanon-range-bar kanon-range-segment absolute top-1/2 h-1.5 -translate-y-1/2 origin-right rounded-l-pill bg-range-downside"
        style={{ left: `${row.bear}%`, width: `${row.base - row.bear}%` }}
      />
      <span
        className="kanon-range-bar kanon-range-segment absolute top-1/2 h-1.5 -translate-y-1/2 origin-left rounded-r-pill bg-range-upside"
        style={{ left: `${row.base}%`, width: `${row.bull - row.base}%` }}
      />
      <span
        className="kanon-range-tick absolute top-1/2 h-4 w-0.5 -translate-x-1/2 -translate-y-1/2 rounded-pill bg-ink-primary ring-2 ring-surface"
        style={{ left: `${row.base}%` }}
      />
    </>
  );
}

function RangeLabels(p: {
  row: ScenarioAxisRow;
  valuation: ValuationScenarioSummary;
  currency: string;
}) {
  const { row, valuation, currency } = p;
  const label =
    "kanon-range-tick absolute top-1/2 inline-flex -translate-y-1/2 items-center whitespace-nowrap font-figure text-xs tabular-nums";
  return (
    <>
      <span
        className={cn(label, "justify-end pr-2 text-ink-muted")}
        style={{ right: `${100 - row.bear}%` }}
      >
        {row.clippedLeft ? <IconChevronLeft size={12} stroke={1.5} /> : null}
        {compactMoney(valuation.bear.targetPrice, currency)}
      </span>
      <span
        className="kanon-range-tick absolute bottom-1/2 mb-2.5 -translate-x-1/2 whitespace-nowrap bg-surface px-1 font-figure text-xs font-medium text-ink-primary tabular-nums group-hover/row:bg-transparent"
        style={{ left: `${row.base}%` }}
      >
        {compactMoney(valuation.base.targetPrice, currency)}
      </span>
      <span className={cn(label, "pl-2 text-ink-secondary")} style={{ left: `${row.bull}%` }}>
        {compactMoney(valuation.bull.targetPrice, currency)}
        {row.clippedRight ? <IconChevronRight size={12} stroke={1.5} /> : null}
      </span>
    </>
  );
}

function describeRange(valuation: ValuationScenarioSummary, currency: string): string {
  const { bear, base, bull, currentPrice } = valuation;
  return `现价 ${formatMoney(currentPrice, currency)}；悲观 ${formatMoney(bear.targetPrice, currency)}，中性 ${formatMoney(base.targetPrice, currency)}，乐观 ${formatMoney(bull.targetPrice, currency)}`;
}

export function ScoreRange(p: {
  valuation: ValuationScenarioSummary;
  axis: ScenarioAxis;
  currency: string;
}) {
  const row = placeOnScenarioAxis(p.valuation, p.axis);
  if (!row) {
    return (
      <p className="flex h-full min-h-12 items-center text-xs text-status-warn">
        三情景顺序无效，先核对目标价
      </p>
    );
  }
  return (
    <div
      role="img"
      aria-label={describeRange(p.valuation, p.currency)}
      className="relative h-full min-h-16 w-full"
    >
      <div aria-hidden="true" className={SCORE_PLOT_INSET}>
        <div className="absolute inset-0 @4xl:hidden">
          <ScoreGuides axis={p.axis} />
        </div>
        <RangeBar row={row} />
        <RangeLabels row={row} valuation={p.valuation} currency={p.currency} />
      </div>
    </div>
  );
}

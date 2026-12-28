"use client";

import {
  isUntouchedScenarioSet,
  placeOnScenarioAxis,
  type ScenarioAxis,
  type ScenarioAxisRow,
  type ValuationScenarioSummary,
} from "@kanon/core";
import { cn, formatMoney, formatQuotePrice, formatTargetPrice } from "@kanon/ui";
import { IconChevronLeft, IconChevronRight } from "@tabler/icons-react";

const LABEL_GAP = "3.25rem";
export const SCORE_PLOT_INSET = "absolute inset-y-0 left-16 right-16";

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
        className="kanon-range-bar kanon-range-segment absolute top-1/2 h-2.5 -translate-y-1/2 origin-right rounded-l-pill bg-range-downside"
        style={{ left: `${row.bear}%`, width: `${row.base - row.bear}%` }}
      />
      <span
        className="kanon-range-bar kanon-range-segment absolute top-1/2 h-2.5 -translate-y-1/2 origin-left rounded-r-pill bg-range-upside"
        style={{ left: `${row.base}%`, width: `${row.bull - row.base}%` }}
      />
      <span
        className="kanon-range-tick absolute top-1/2 h-6 w-1 -translate-x-1/2 -translate-y-1/2 rounded-pill bg-ink-primary ring-2 ring-(--score-row)"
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
    "kanon-range-tick absolute top-1/2 inline-flex h-5 -translate-y-1/2 items-center whitespace-nowrap bg-(--score-row) px-1.5 font-figure text-xs tabular-nums transition-colors duration-150 ease-[var(--ease-kanon)]";
  return (
    <>
      <span
        className={cn(label, "mr-1 justify-end text-ink-muted")}
        style={{ right: `${100 - row.bear}%` }}
      >
        {row.clippedLeft ? <IconChevronLeft size={12} stroke={1.5} /> : null}
        {formatTargetPrice(valuation.bear.targetPrice, currency)}
      </span>
      <span
        className="kanon-range-tick absolute bottom-1/2 mb-3.5 -translate-x-1/2 whitespace-nowrap bg-(--score-row) px-1.5 font-figure text-xs font-semibold text-ink-primary tabular-nums transition-colors duration-150 ease-[var(--ease-kanon)]"
        style={{ left: `${row.base}%` }}
      >
        {formatTargetPrice(valuation.base.targetPrice, currency)}
      </span>
      <span className={cn(label, "ml-1 text-ink-secondary")} style={{ left: `${row.bull}%` }}>
        {formatTargetPrice(valuation.bull.targetPrice, currency)}
        {row.clippedRight ? <IconChevronRight size={12} stroke={1.5} /> : null}
      </span>
    </>
  );
}

function describeRange(valuation: ValuationScenarioSummary, currency: string): string {
  const { bear, base, bull, currentPrice } = valuation;
  return `现价 ${formatQuotePrice(currentPrice, currency)}；悲观 ${formatMoney(bear.targetPrice, currency)}，中性 ${formatMoney(base.targetPrice, currency)}，乐观 ${formatMoney(bull.targetPrice, currency)}`;
}

function UnsetRange({ axis }: { axis: ScenarioAxis }) {
  return (
    <div className="relative h-full min-h-16 w-full">
      <div className={SCORE_PLOT_INSET}>
        <div aria-hidden="true" className="absolute inset-0 @4xl:hidden">
          <ScoreGuides axis={axis} />
        </div>
        <span
          aria-hidden="true"
          className="absolute left-1/2 top-1/2 size-2 -translate-x-1/2 -translate-y-1/2 rounded-pill border-[1.5px] border-accent-coral bg-(--score-row)"
        />
        <span className="absolute left-1/2 top-1/2 ml-3 -translate-y-1/2 whitespace-nowrap bg-(--score-row) px-1.5 text-xs text-ink-muted">
          尚未设定三情景
        </span>
      </div>
    </div>
  );
}

export function ScoreRange(p: {
  valuation: ValuationScenarioSummary;
  axis: ScenarioAxis;
  currency: string;
}) {
  if (isUntouchedScenarioSet(p.valuation)) return <UnsetRange axis={p.axis} />;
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

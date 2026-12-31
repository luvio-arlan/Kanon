"use client";

import {
  buildScenarioAxis,
  type MarketQuoteSnapshot,
  type PortfolioDiagnosis,
  type ScenarioAxis,
  type ThesisDetail,
} from "@kanon/core";
import { cn } from "@kanon/ui";
import { useEffect, useMemo, useRef } from "react";
import { SCORE_PLOT_INSET, ScoreGuides } from "./score-range";
import { SCORE_GRID, ScoreRow } from "./score-row";

function formatTick(pct: number): string {
  if (pct === 0) return "现价";
  return `${pct > 0 ? "+" : "−"}${Math.round(Math.abs(pct))}%`;
}

function AxisLabels({ axis }: { axis: ScenarioAxis }) {
  return (
    <div className="relative h-5">
      <div className={SCORE_PLOT_INSET}>
        {axis.ticks.map((tick) => (
          <span
            key={tick.pct}
            className={cn(
              "absolute top-0 -translate-x-1/2 whitespace-nowrap font-figure tabular-nums",
              tick.pct === 0 && "font-semibold text-accent-coral",
            )}
            style={{ left: `${tick.positionPct}%` }}
          >
            {formatTick(tick.pct)}
          </span>
        ))}
      </div>
    </div>
  );
}

function ScoreHeader({ axis }: { axis: ScenarioAxis }) {
  return (
    <div aria-hidden="true" className={cn("px-3 pb-2 pt-1 text-xs text-ink-muted", SCORE_GRID)}>
      <span className="hidden @4xl:block">公司</span>
      <AxisLabels axis={axis} />
      <span className="hidden text-right @4xl:block">中性年化</span>
      <span className="hidden text-right @4xl:block">赔率</span>
      <span className="hidden text-right @4xl:block">五维诊断</span>
      <span className="hidden text-right @4xl:block">成熟度</span>
      <span className="hidden @4xl:block" />
    </div>
  );
}

function SharedAxisOverlay({ axis }: { axis: ScenarioAxis }) {
  return (
    <div
      aria-hidden="true"
      className={cn("pointer-events-none absolute inset-0 hidden px-3", SCORE_GRID)}
    >
      <span />
      <div className="relative">
        <div className={SCORE_PLOT_INSET}>
          <ScoreGuides axis={axis} />
        </div>
      </div>
    </div>
  );
}

function ScoreLegend() {
  return (
    <p className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 px-3 text-xs text-ink-muted">
      <span className="inline-flex items-center gap-1.5">
        <span aria-hidden="true" className="h-1.5 w-5 rounded-pill bg-range-downside" />
        悲观至中性
      </span>
      <span className="inline-flex items-center gap-1.5">
        <span aria-hidden="true" className="h-1.5 w-5 rounded-pill bg-range-upside" />
        中性至乐观
      </span>
      <span>所有公司以各自现价为零点，横轴为对数涨跌幅</span>
    </p>
  );
}

export function ScoreView(p: {
  theses: readonly ThesisDetail[];
  quotes: Readonly<Record<string, MarketQuoteSnapshot>>;
  diagnosis: PortfolioDiagnosis;
  selectedIndex: number;
  onQuickInspect: (thesis: ThesisDetail) => void;
}) {
  const listRef = useRef<HTMLUListElement>(null);
  const axis = useMemo(() => buildScenarioAxis(p.theses.map((t) => t.valuation)), [p.theses]);
  useEffect(() => {
    if (p.selectedIndex < 0) return;
    const row = listRef.current?.children[p.selectedIndex];
    if (row instanceof HTMLElement)
      row.scrollIntoView({
        block: "nearest",
        behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
          ? "instant"
          : "smooth",
      });
  }, [p.selectedIndex]);
  return (
    <section aria-label="跟踪标的列表" className="@container -mx-3">
      <ScoreHeader axis={axis} />
      <div className="relative">
        <SharedAxisOverlay axis={axis} />
        <ul
          ref={listRef}
          className="relative divide-y divide-hairline border-y border-hairline @4xl:divide-hairline/60"
        >
          {p.theses.map((thesis, index) => (
            <ScoreRow
              key={thesis.id}
              thesis={thesis}
              quote={p.quotes[thesis.ticker]}
              axis={axis}
              diagnosis={p.diagnosis.byThesis.get(thesis.id)}
              voice={index}
              selected={index === p.selectedIndex}
              onQuickInspect={p.onQuickInspect}
            />
          ))}
        </ul>
      </div>
      <ScoreLegend />
    </section>
  );
}

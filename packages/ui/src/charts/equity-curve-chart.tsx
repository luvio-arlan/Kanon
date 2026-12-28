"use client";

import { useEffect, useId, useState } from "react";
import {
  Area,
  CartesianGrid,
  ComposedChart,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { summarizeEquityCurve } from "./chart-summaries";

export interface EquityCurvePoint {
  date: string;
  wealth: number;
  benchmarkWealth: number;
}

export interface EquityCurveChartProps {
  data: readonly EquityCurvePoint[];
  seriesLabel: string;
  benchmarkLabel: string;
}

const AXIS_TICK = { fill: "var(--ink-muted)", fontSize: 12, fontFamily: "var(--font-mono)" };
const AXIS_BASE = { tickLine: false, axisLine: false, tick: AXIS_TICK };
const CURSOR_STYLE = { stroke: "var(--border-strong)", strokeWidth: 1, strokeDasharray: "3 3" };
const SERIES_DOT = {
  r: 4,
  fill: "var(--bg-surface)",
  stroke: "var(--accent-coral)",
  strokeWidth: 2,
};
const BENCH_DOT = {
  r: 3.5,
  fill: "var(--bg-surface)",
  stroke: "var(--ink-muted)",
  strokeWidth: 1.5,
};
const pct = (w: number) => `${((w - 1) * 100).toFixed(0)}%`;
const signedPct = (diff: number) => `${diff >= 0 ? "+" : ""}${(diff * 100).toFixed(1)}%`;

interface TooltipProps {
  active?: boolean;
  payload?: ReadonlyArray<{ payload?: EquityCurvePoint }>;
  labels: { series: string; benchmark: string };
}

function CurveTooltip({ active, payload, labels }: TooltipProps) {
  const p = payload?.[0]?.payload;
  if (!active || !p) return null;
  const spread = p.wealth - p.benchmarkWealth;
  return (
    <div className="kanon-glass-card rounded-panel px-3.5 py-2.5 font-figure text-xs tabular-nums">
      <div className="border-b border-hairline pb-1.5 font-semibold text-ink-primary">{p.date}</div>
      <div className="mt-1.5 space-y-1">
        <div className="flex items-center justify-between gap-4">
          <span className="inline-flex items-center gap-1.5 font-sans text-ink-muted">
            <span className="h-1.5 w-1.5 rounded-pill bg-accent-coral" />
            {labels.series}
          </span>
          <span className="font-semibold text-accent-coral">{pct(p.wealth)}</span>
        </div>
        <div className="flex items-center justify-between gap-4">
          <span className="inline-flex items-center gap-1.5 font-sans text-ink-muted">
            <span className="h-1.5 w-1.5 rounded-pill bg-ink-muted" />
            {labels.benchmark}
          </span>
          <span className="text-ink-primary">{pct(p.benchmarkWealth)}</span>
        </div>
        <div className="flex items-center justify-between gap-4 border-t border-hairline pt-1">
          <span className="font-sans text-ink-muted">差值</span>
          <span className={spread >= 0 ? "text-status-pass" : "text-status-fail"}>
            {signedPct(spread)}
          </span>
        </div>
      </div>
    </div>
  );
}

function Legend({ seriesLabel, benchmarkLabel }: Omit<EquityCurveChartProps, "data">) {
  return (
    <div className="mb-3 flex items-center gap-4 text-xs text-ink-muted">
      <span className="inline-flex items-center gap-1.5">
        <span className="h-0.5 w-3.5 rounded-pill bg-accent-coral" />
        {seriesLabel}
      </span>
      <span className="inline-flex items-center gap-1.5">
        <span className="h-0 w-3.5 border-t border-dashed border-ink-muted" />
        {benchmarkLabel}
      </span>
    </div>
  );
}

function CurveBody(p: {
  data: EquityCurvePoint[];
  gradientId: string;
  labels: { series: string; benchmark: string };
}) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <ComposedChart data={p.data} margin={{ top: 8, right: 8, bottom: 4, left: -4 }}>
        <defs>
          <linearGradient id={p.gradientId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--accent-coral)" stopOpacity={0.16} />
            <stop offset="100%" stopColor="var(--accent-coral)" stopOpacity={0.01} />
          </linearGradient>
        </defs>
        <CartesianGrid vertical={false} stroke="var(--border-hairline)" strokeDasharray="3 3" />
        <ReferenceLine y={1} stroke="var(--border-strong)" strokeDasharray="4 4" />
        <XAxis dataKey="date" minTickGap={48} {...AXIS_BASE} />
        <YAxis width={46} tickFormatter={pct} domain={["auto", "auto"]} {...AXIS_BASE} />
        <Tooltip cursor={CURSOR_STYLE} content={<CurveTooltip labels={p.labels} />} />
        <Line
          type="monotone"
          dataKey="benchmarkWealth"
          stroke="var(--ink-muted)"
          strokeWidth={1.5}
          strokeDasharray="4 3"
          dot={false}
          activeDot={BENCH_DOT}
          isAnimationActive={false}
        />
        <Area
          type="monotone"
          dataKey="wealth"
          stroke="var(--accent-coral)"
          strokeWidth={2}
          fill={`url(#${p.gradientId})`}
          dot={false}
          activeDot={SERIES_DOT}
          isAnimationActive={false}
        />
      </ComposedChart>
    </ResponsiveContainer>
  );
}

export function EquityCurveChart({ data, seriesLabel, benchmarkLabel }: EquityCurveChartProps) {
  const gradientId = useId();
  const [mounted, setMounted] = useState(false);
  useEffect(() => {
    setMounted(true);
  }, []);
  if (!mounted) {
    return <div aria-hidden="true" className="kanon-shimmer h-64 w-full rounded-control" />;
  }
  if (data.length === 0) {
    return (
      <div className="flex h-64 w-full items-center justify-center rounded-control border border-hairline bg-canvas/40 text-xs text-ink-muted">
        暂无净值序列
      </div>
    );
  }
  return (
    <div>
      <Legend seriesLabel={seriesLabel} benchmarkLabel={benchmarkLabel} />
      <div
        className="h-64 w-full"
        role="img"
        aria-label={summarizeEquityCurve(data, { series: seriesLabel, benchmark: benchmarkLabel })}
      >
        <CurveBody
          data={[...data]}
          gradientId={gradientId}
          labels={{ series: seriesLabel, benchmark: benchmarkLabel }}
        />
      </div>
    </div>
  );
}

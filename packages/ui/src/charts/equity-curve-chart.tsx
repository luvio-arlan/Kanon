"use client";

import { useEffect, useState } from "react";
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

export interface EquityCurvePoint {
  date: string;
  /** Flow-neutral wealth index, 1 = start. */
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
const pct = (w: number) => `${((w - 1) * 100).toFixed(0)}%`;

interface TooltipProps {
  active?: boolean;
  payload?: ReadonlyArray<{ payload?: EquityCurvePoint }>;
  labels: { series: string; benchmark: string };
}

function CurveTooltip({ active, payload, labels }: TooltipProps) {
  const p = payload?.[0]?.payload;
  if (!active || !p) return null;
  return (
    <div className="rounded-panel border border-strong bg-surface-elevated px-3.5 py-2.5 font-mono text-xs tabular-nums shadow-dropdown">
      <div className="font-semibold text-ink-primary">{p.date}</div>
      <div className="mt-1.5 flex justify-between gap-4">
        <span className="font-sans text-ink-muted">{labels.series}</span>
        <span className="text-accent-coral">{pct(p.wealth)}</span>
      </div>
      <div className="flex justify-between gap-4">
        <span className="font-sans text-ink-muted">{labels.benchmark}</span>
        <span className="text-ink-primary">{pct(p.benchmarkWealth)}</span>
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
        <span className="h-0.5 w-3.5 rounded-pill bg-ink-muted" />
        {benchmarkLabel}
      </span>
    </div>
  );
}

/** Strategy vs buy-and-hold on the flow-neutral (TWR) wealth index. */
export function EquityCurveChart({ data, seriesLabel, benchmarkLabel }: EquityCurveChartProps) {
  const [mounted, setMounted] = useState(false);
  useEffect(() => {
    setMounted(true);
  }, []);
  if (!mounted)
    return <div aria-hidden="true" className="h-64 w-full rounded-control bg-muted/40" />;
  return (
    <div>
      <Legend seriesLabel={seriesLabel} benchmarkLabel={benchmarkLabel} />
      <div className="h-64 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={[...data]} margin={{ top: 8, right: 8, bottom: 4, left: -8 }}>
            <CartesianGrid vertical={false} stroke="var(--border-hairline)" strokeDasharray="3 3" />
            <XAxis dataKey="date" minTickGap={48} {...AXIS_BASE} />
            <YAxis tickFormatter={pct} domain={["auto", "auto"]} {...AXIS_BASE} />
            <Tooltip
              content={<CurveTooltip labels={{ series: seriesLabel, benchmark: benchmarkLabel }} />}
            />
            <Line
              type="monotone"
              dataKey="benchmarkWealth"
              stroke="var(--ink-muted)"
              strokeWidth={1.5}
              dot={false}
              isAnimationActive={false}
            />
            <Line
              type="monotone"
              dataKey="wealth"
              stroke="var(--accent-coral)"
              strokeWidth={2}
              dot={false}
              isAnimationActive={false}
            />
          </LineChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

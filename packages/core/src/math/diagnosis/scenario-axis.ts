import type { ValuationScenarioSummary } from "../../schemas/thesis";

export interface ScenarioAxis {
  maxLog: number;
  ticks: ReadonlyArray<{ pct: number; positionPct: number }>;
}

export interface ScenarioAxisRow {
  bear: number;
  base: number;
  bull: number;
  clippedLeft: boolean;
  clippedRight: boolean;
}

type AxisInput = Pick<ValuationScenarioSummary, "currentPrice" | "bear" | "base" | "bull">;

const WIDE_TICKS = [-75, -50, 0, 100, 300] as const;
const NARROW_TICKS = [-50, -25, 0, 33.3, 100] as const;
const WIDE_AXIS_LOG = Math.log(2.4);
const MIN_AXIS_LOG = Math.log(1.5);
const MAX_AXIS_LOG = Math.log(4);
const AXIS_PADDING = 1.06;

function logReturn(target: number, price: number): number | null {
  if (!(target > 0) || !(price > 0)) return null;
  return Math.log(target / price);
}

function toPosition(value: number, maxLog: number): number {
  const clamped = Math.max(-maxLog, Math.min(maxLog, value));
  return 50 + (clamped / maxLog) * 50;
}

export function buildScenarioAxis(rows: readonly AxisInput[]): ScenarioAxis {
  const extents = rows.flatMap((r) =>
    [r.bear, r.bull].map((c) => Math.abs(logReturn(c.targetPrice, r.currentPrice) ?? 0)),
  );
  const widest = Math.max(MIN_AXIS_LOG, ...extents) * AXIS_PADDING;
  const maxLog = Math.min(MAX_AXIS_LOG, widest);
  const candidates = maxLog >= WIDE_AXIS_LOG ? WIDE_TICKS : NARROW_TICKS;
  const ticks = candidates
    .map((pct) => ({ pct, log: Math.log(1 + pct / 100) }))
    .filter((t) => Math.abs(t.log) <= maxLog * 0.94)
    .map((t) => ({ pct: t.pct, positionPct: toPosition(t.log, maxLog) }));
  return { maxLog, ticks };
}

export function placeOnScenarioAxis(row: AxisInput, axis: ScenarioAxis): ScenarioAxisRow | null {
  const bear = logReturn(row.bear.targetPrice, row.currentPrice);
  const base = logReturn(row.base.targetPrice, row.currentPrice);
  const bull = logReturn(row.bull.targetPrice, row.currentPrice);
  if (bear === null || base === null || bull === null || !(bear <= base && base <= bull))
    return null;
  return {
    bear: toPosition(bear, axis.maxLog),
    base: toPosition(base, axis.maxLog),
    bull: toPosition(bull, axis.maxLog),
    clippedLeft: bear < -axis.maxLog,
    clippedRight: bull > axis.maxLog,
  };
}

import type { BacktestConfig, BacktestStrategy } from "../../contracts/lab";
import { roundTo } from "../valuation-scenarios";
import { type DeflatedSharpeReport, deflatedSharpeFromReturns } from "./deflated-sharpe";
import { runBacktestEngine } from "./engine";
import { computeLeverageMirror, type LeverageMirror } from "./leverage-mirror";
import {
  type BacktestMetrics,
  computeBacktestMetrics,
  dailyRiskFree,
  TRADING_DAYS_PER_YEAR,
  wealthIndex,
} from "./metrics";
import { type PboReport, probabilityOfBacktestOverfitting } from "./pbo";
import { buildSensitivityGrid, centerCell } from "./sensitivity";
import { periodSharpe } from "./stats";
import { createStrategyRunner, strategyNeedsFundamentals, valuationMetric } from "./strategies";
import type { BacktestMarketData, EngineRun, EngineTotals } from "./types";
import { type WalkForwardReport, walkForward } from "./walk-forward";

export const MIN_BACKTEST_BARS = 60;
const MAX_CURVE_POINTS = 400;

export interface CurvePoint {
  date: string;
  nav: number;
  wealth: number;
  benchmarkWealth: number;
}

export interface SensitivityHeatmap {
  rowKey: string;
  colKey: string;
  rows: number[];
  cols: number[];
  /** Annualized Sharpe per cell; null where the parameter pair is not runnable. */
  sharpe: (number | null)[][];
  cagrPct: (number | null)[][];
  center: [number, number];
}

export interface StrategyLabResult {
  metrics: BacktestMetrics;
  benchmark: BacktestMetrics;
  totals: EngineTotals;
  curve: CurvePoint[];
  honesty: {
    /** Trials in this run (runnable grid cells). */
    runTrials: number;
    /** Trials across the whole experiment group, this run included. */
    experimentTrials: number;
    deflated: DeflatedSharpeReport | null;
    pbo: PboReport | null;
    walkForward: WalkForwardReport | null;
    sensitivity: SensitivityHeatmap;
  };
  leverageMirror: LeverageMirror;
  /** Per-period Sharpe of every trial in this run, persisted for experiment-level DSR. */
  trialSharpes: number[];
  coverage: { firstDate: string; lastDate: string; bars: number; dividends: number };
}

export type StrategyLabOutcome =
  | { ok: true; result: StrategyLabResult }
  | { ok: false; reason: "insufficient_bars" | "no_fundamentals" };

function windowMarket(market: BacktestMarketData, cfg: BacktestConfig): BacktestMarketData {
  const inRange = (d: string) => d >= cfg.startDate && d <= cfg.endDate;
  return {
    bars: market.bars.filter((b) => inRange(b.date) && b.close > 0),
    splits: market.splits.filter((s) => inRange(s.exDate)),
    dividends: market.dividends.filter((d) => inRange(d.exDate)),
    fundamentals: market.fundamentals.filter((f) => f.filedAt < cfg.endDate),
  };
}

function hasUsableFundamentals(market: BacktestMarketData, strategy: BacktestStrategy): boolean {
  if (!strategyNeedsFundamentals(strategy)) return true;
  const metric = strategy.kind === "valuation_band" ? strategy.metric : "pe";
  return market.fundamentals.some(
    (f) =>
      valuationMetric(
        { index: 0, date: "", price: 1, cash: 0, shares: 0, fundamentals: f },
        metric,
      ) !== null,
  );
}

function run(market: BacktestMarketData, cfg: BacktestConfig, strategy: BacktestStrategy) {
  return runBacktestEngine({
    market,
    strategy: createStrategyRunner(strategy, cfg.initialCapital),
    initialCapital: cfg.initialCapital,
    costs: cfg,
  });
}

const excess = (r: EngineRun, rf: number) => r.days.map((d) => d.ret - rf);

function runGrid(market: BacktestMarketData, cfg: BacktestConfig, rf: number) {
  const grid = buildSensitivityGrid(cfg.strategy);
  const series: number[][] = [];
  const toCell = (s: BacktestStrategy | null) => {
    if (!s) return { sharpe: null, cagrPct: null };
    const r = run(market, cfg, s);
    series.push(excess(r, rf));
    const m = computeBacktestMetrics(r, cfg.riskFreeRatePct);
    return { sharpe: m.sharpe, cagrPct: m.cagrPct };
  };
  const cells = grid.cells.map((row) => row.map(toCell));
  const heatmap: SensitivityHeatmap = {
    rowKey: grid.rows.key,
    colKey: grid.cols.key,
    rows: grid.rows.values,
    cols: grid.cols.values,
    sharpe: cells.map((row) => row.map((c) => c.sharpe)),
    cagrPct: cells.map((row) => row.map((c) => c.cagrPct)),
    center: centerCell(grid, cfg.strategy),
  };
  return { heatmap, series };
}

function downsampleCurve(main: EngineRun, bench: EngineRun): CurvePoint[] {
  const w = wealthIndex(main.days.map((d) => d.ret));
  const bw = wealthIndex(bench.days.map((d) => d.ret));
  const step = Math.max(1, Math.ceil(main.days.length / MAX_CURVE_POINTS));
  return main.days.flatMap((d, i) =>
    i % step === 0 || i === main.days.length - 1
      ? [
          {
            date: d.date,
            nav: roundTo(d.nav, 2),
            wealth: roundTo(w[i] ?? 1, 4),
            benchmarkWealth: roundTo(bw[i] ?? 1, 4),
          },
        ]
      : [],
  );
}

function roundTotals(t: EngineTotals): EngineTotals {
  const r = (v: number) => roundTo(v, 2);
  return {
    commission: r(t.commission),
    slippage: r(t.slippage),
    dividends: r(t.dividends),
    contributions: r(t.contributions),
    tradedNotional: r(t.tradedNotional),
    trades: t.trades,
  };
}

/** Benchmark: everything invested on day one, nothing traded afterwards except dividends. */
const BUY_AND_HOLD: BacktestStrategy = {
  kind: "dca",
  contribution: 0,
  everyDays: TRADING_DAYS_PER_YEAR,
  initialInvestPct: 100,
};

function coverageOf(market: BacktestMarketData): StrategyLabResult["coverage"] {
  return {
    firstDate: market.bars[0]?.date ?? "",
    lastDate: market.bars[market.bars.length - 1]?.date ?? "",
    bars: market.bars.length,
    dividends: market.dividends.length,
  };
}

/**
 * Runs the configured strategy plus its 5×5 parameter neighbourhood, then scores the candidate
 * against every trial in the experiment (DSR), across CSCV splits (PBO) and walk-forward.
 */
export function runStrategyLab(params: {
  config: BacktestConfig;
  market: BacktestMarketData;
  priorTrialSharpes?: readonly number[];
}): StrategyLabOutcome {
  const cfg = params.config;
  const market = windowMarket(params.market, cfg);
  if (market.bars.length < MIN_BACKTEST_BARS) return { ok: false, reason: "insufficient_bars" };
  if (!hasUsableFundamentals(market, cfg.strategy)) return { ok: false, reason: "no_fundamentals" };
  const rf = dailyRiskFree(cfg.riskFreeRatePct);
  const main = run(market, cfg, cfg.strategy);
  const bench = run(market, { ...cfg, initialCapital: 1 }, BUY_AND_HOLD);
  const grid = runGrid(market, cfg, rf);
  // A variant that never trades has no defined Sharpe; it is still a trial, scored as no skill.
  const trialSharpes = grid.series.map((s) => periodSharpe(s) ?? 0);
  const allTrials = [...(params.priorTrialSharpes ?? []), ...trialSharpes];
  const mainReturns = main.days.map((d) => d.ret);
  const dates = main.days.map((d) => d.date);
  return {
    ok: true,
    result: {
      metrics: computeBacktestMetrics(main, cfg.riskFreeRatePct),
      benchmark: computeBacktestMetrics(bench, cfg.riskFreeRatePct),
      totals: roundTotals(main.totals),
      curve: downsampleCurve(main, bench),
      honesty: {
        runTrials: grid.series.length,
        experimentTrials: allTrials.length,
        deflated: deflatedSharpeFromReturns(excess(main, rf), allTrials),
        pbo: probabilityOfBacktestOverfitting(grid.series),
        walkForward: walkForward(grid.series, dates),
        sensitivity: grid.heatmap,
      },
      leverageMirror: computeLeverageMirror(mainReturns, wealthIndex(mainReturns), rf),
      trialSharpes,
      coverage: coverageOf(market),
    },
  };
}

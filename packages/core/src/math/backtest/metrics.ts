import { computeMaxDrawdown } from "../performance/drawdown";
import { roundTo } from "../valuation-scenarios";
import { mean, periodSharpe, sampleStd } from "./stats";
import type { EngineRun } from "./types";

export const TRADING_DAYS_PER_YEAR = 252;

export interface BacktestMetrics {
  cagrPct: number | null;
  volatilityPct: number | null;
  maxDrawdownPct: number | null;
  sharpe: number | null;
  sortino: number | null;
  /** Annualized one-way turnover: traded notional / 2 / average NAV / years. */
  turnoverPct: number | null;
  totalReturnPct: number | null;
  finalNav: number;
  years: number;
}

export function dailyRiskFree(riskFreeRatePct: number): number {
  return (1 + riskFreeRatePct / 100) ** (1 / TRADING_DAYS_PER_YEAR) - 1;
}

/** Flow-neutral wealth index (starts at 1) compounded from the daily returns. */
export function wealthIndex(returns: readonly number[]): number[] {
  let w = 1;
  return returns.map((r) => {
    w *= 1 + r;
    return w;
  });
}

function sortino(returns: readonly number[], rf: number): number | null {
  if (returns.length < 2) return null;
  let downside = 0;
  for (const r of returns) downside += Math.min(0, r - rf) ** 2;
  const dd = Math.sqrt(downside / returns.length);
  if (!(dd > 1e-12)) return null;
  return ((mean(returns) - rf) / dd) * Math.sqrt(TRADING_DAYS_PER_YEAR);
}

const round2 = (v: number | null) => (v === null || !Number.isFinite(v) ? null : roundTo(v, 2));

/** CAGR / volatility / Sharpe / Sortino / drawdown on the flow-neutral TWR series. */
export function computeBacktestMetrics(run: EngineRun, riskFreeRatePct: number): BacktestMetrics {
  const returns = run.days.map((d) => d.ret);
  const wealth = wealthIndex(returns);
  const years = returns.length / TRADING_DAYS_PER_YEAR;
  const finalWealth = wealth[wealth.length - 1] ?? 1;
  const rf = dailyRiskFree(riskFreeRatePct);
  const sr = periodSharpe(returns, rf);
  const avgNav = mean(run.days.map((d) => d.nav));
  const dd = computeMaxDrawdown(
    run.days.map((d, i) => ({ date: d.date, twrCumPct: ((wealth[i] ?? 1) - 1) * 100 })),
  );
  return {
    cagrPct: years > 0 && finalWealth > 0 ? round2((finalWealth ** (1 / years) - 1) * 100) : null,
    volatilityPct: round2(sampleStd(returns) * Math.sqrt(TRADING_DAYS_PER_YEAR) * 100),
    maxDrawdownPct: dd.maxDrawdownPct,
    sharpe: round2(sr === null ? null : sr * Math.sqrt(TRADING_DAYS_PER_YEAR)),
    sortino: round2(sortino(returns, rf)),
    turnoverPct:
      years > 0 && avgNav > 0
        ? round2((run.totals.tradedNotional / 2 / avgNav / years) * 100)
        : null,
    totalReturnPct: round2((finalWealth - 1) * 100),
    finalNav: roundTo(run.days[run.days.length - 1]?.nav ?? 0, 2),
    years: roundTo(years, 2),
  };
}

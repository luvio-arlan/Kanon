import { roundTo } from "../valuation-scenarios";

export interface DailyNavFlowPoint {
  date: string;
  nav: number;
  netFlow: number;
}

export interface TwrResult {
  twrPct: number | null;
  annualizedTwrPct: number | null;
  modifiedDietzPct: number | null;
  cumSeries: Array<number | null>;
  tradingDays: number;
}

function computeModifiedDietzPct(points: readonly DailyNavFlowPoint[]): number | null {
  const first = points[0];
  const last = points[points.length - 1];
  if (!first || !last || points.length < 2) return null;
  const startMs = Date.parse(`${first.date}T00:00:00Z`);
  const endMs = Date.parse(`${last.date}T00:00:00Z`);
  const totalDays = Math.max(1, (endMs - startMs) / 86_400_000);
  const v0 = first.nav;
  let sumFlows = 0;
  let weightedFlows = 0;
  for (let i = 1; i < points.length; i += 1) {
    const pt = points[i];
    if (!pt || Math.abs(pt.netFlow) <= 1e-9) continue;
    const elapsed = Math.max(0, (Date.parse(`${pt.date}T00:00:00Z`) - startMs) / 86_400_000);
    const w = Math.max(0, Math.min(1, (totalDays - elapsed) / totalDays));
    sumFlows += pt.netFlow;
    weightedFlows += w * pt.netFlow;
  }
  const denom = v0 + weightedFlows;
  if (denom <= 0.01) return null;
  return roundTo(((last.nav - v0 - sumFlows) / denom) * 100, 2);
}

/** Daily TWR sub-period return with same-day inflows at start of day; shared by FX contribution linking. */
function computeDayReturn(prev: DailyNavFlowPoint, curr: DailyNavFlowPoint): number | null {
  const denom = prev.nav + Math.max(0, curr.netFlow);
  if (denom <= 0.01) return null;
  const dayRet = (curr.nav - prev.nav - curr.netFlow) / denom;
  return Number.isFinite(dayRet) && dayRet > -1 ? dayRet : null;
}

/** Computes daily chained Time-Weighted Return (TWR) and Modified Dietz return (S1). */
export function computeDailyTwr(points: readonly DailyNavFlowPoint[]): TwrResult {
  if (points.length === 0) {
    return {
      twrPct: null,
      annualizedTwrPct: null,
      modifiedDietzPct: null,
      cumSeries: [],
      tradingDays: 0,
    };
  }
  let factor = 1;
  let activeDays = 0;
  const cumSeries: Array<number | null> = [0];
  for (let i = 1; i < points.length; i += 1) {
    const prev = points[i - 1];
    const curr = points[i];
    const dayRet = prev && curr ? computeDayReturn(prev, curr) : null;
    if (dayRet !== null) {
      factor *= 1 + dayRet;
      activeDays += 1;
    }
    cumSeries.push(roundTo((factor - 1) * 100, 2));
  }
  const twrPct = activeDays > 0 ? roundTo((factor - 1) * 100, 2) : null;
  const annualizedTwrPct =
    activeDays >= 252 && factor > 0 ? roundTo((factor ** (252 / activeDays) - 1) * 100, 2) : null;
  return {
    twrPct,
    annualizedTwrPct,
    modifiedDietzPct: computeModifiedDietzPct(points),
    cumSeries,
    tradingDays: activeDays,
  };
}

/**
 * Carino-linked split of chained TWR into FX and local contributions (V1-3).
 * Per day: `c_fx,t = ΔFX_t / (NAV_{t-1} + F_t⁺)`, `c_loc,t = r_t − c_fx,t` (prices, dividends, fees);
 * `k_t = ln(1+r_t)/r_t`, `K = ln(1+R)/R`, `C = Σ (k_t / K) · c_t`, so `C_loc + C_fx = TWR` exactly.
 */
export function linkFxContributionCarino(
  points: readonly DailyNavFlowPoint[],
  dailyFxBase: readonly number[],
): { localPct: number; fxPct: number } | null {
  let factor = 1;
  let active = 0;
  let sumLoc = 0;
  let sumFx = 0;
  for (let i = 1; i < points.length; i += 1) {
    const prev = points[i - 1];
    const curr = points[i];
    const r = prev && curr ? computeDayReturn(prev, curr) : null;
    if (r === null || !prev || !curr) continue;
    const denom = prev.nav + Math.max(0, curr.netFlow);
    const cFx = (dailyFxBase[i] ?? 0) / denom;
    const k = Math.abs(r) < 1e-12 ? 1 : Math.log1p(r) / r;
    sumFx += k * cFx;
    sumLoc += k * (r - cFx);
    factor *= 1 + r;
    active += 1;
  }
  if (active === 0) return null;
  const total = factor - 1;
  const bigK = Math.abs(total) < 1e-12 ? 1 : Math.log1p(total) / total;
  return { localPct: roundTo((sumLoc / bigK) * 100, 2), fxPct: roundTo((sumFx / bigK) * 100, 2) };
}

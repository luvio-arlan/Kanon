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

function computeDayZeroReturn(first: DailyNavFlowPoint | undefined): number | null {
  if (!first || first.netFlow <= 0.01) return null;
  const dayRet = (first.nav - first.netFlow) / first.netFlow;
  return Number.isFinite(dayRet) && dayRet >= -1 ? dayRet : null;
}

function parseIsoDayMs(date: string): number {
  return Date.parse(`${date}T00:00:00Z`);
}

function accumulateMidFlows(
  points: readonly DailyNavFlowPoint[],
  startMs: number,
  totalDays: number,
): { sumFlows: number; weightedFlows: number } {
  let sumFlows = 0;
  let weightedFlows = 0;
  for (let i = 1; i < points.length; i += 1) {
    const pt = points[i];
    if (!pt || Math.abs(pt.netFlow) <= 1e-9) continue;
    const elapsed = Math.max(0, (parseIsoDayMs(pt.date) - startMs) / 86_400_000);
    if (!Number.isFinite(elapsed)) continue;
    const w = Math.max(0, Math.min(1, (totalDays - elapsed) / totalDays));
    sumFlows += pt.netFlow;
    weightedFlows += w * pt.netFlow;
  }
  return { sumFlows, weightedFlows };
}

function computeModifiedDietzPct(points: readonly DailyNavFlowPoint[]): number | null {
  const first = points[0];
  const last = points[points.length - 1];
  if (!first || !last) return null;
  const hasDayZeroFlow = first.netFlow > 0.01;
  if (points.length < 2 && !hasDayZeroFlow) return null;
  const startMs = parseIsoDayMs(first.date);
  const endMs = parseIsoDayMs(last.date);
  if (!Number.isFinite(startMs) || !Number.isFinite(endMs)) return null;
  const totalDays = Math.max(1, (endMs - startMs) / 86_400_000);
  const mid = accumulateMidFlows(points, startMs, totalDays);
  const v0 = hasDayZeroFlow ? 0 : first.nav;
  const sumFlows = mid.sumFlows + (hasDayZeroFlow ? first.netFlow : 0);
  const weightedFlows = mid.weightedFlows + (hasDayZeroFlow ? first.netFlow : 0);
  const denom = v0 + weightedFlows;
  if (denom <= 0.01) return null;
  return roundTo(((last.nav - v0 - sumFlows) / denom) * 100, 2);
}

function computeDayReturn(prev: DailyNavFlowPoint, curr: DailyNavFlowPoint): number | null {
  const denom = prev.nav + Math.max(0, curr.netFlow);
  if (denom <= 0.01) return null;
  const dayRet = (curr.nav - prev.nav - curr.netFlow) / denom;
  return Number.isFinite(dayRet) && dayRet >= -1 ? dayRet : null;
}

function computeAnnualizedTwrPct(
  points: readonly DailyNavFlowPoint[],
  activeDays: number,
  factor: number,
): number | null {
  if (activeDays <= 0 || factor <= 0) return null;
  const first = points[0];
  const last = points[points.length - 1];
  if (!first || !last) return null;
  const startMs = Date.parse(`${first.date}T00:00:00Z`);
  const endMs = Date.parse(`${last.date}T00:00:00Z`);
  if (Number.isFinite(startMs) && Number.isFinite(endMs)) {
    const calendarDays = (endMs - startMs) / 86_400_000;
    return calendarDays >= 365 ? roundTo((factor ** (365.25 / calendarDays) - 1) * 100, 2) : null;
  }
  return activeDays >= 252 ? roundTo((factor ** (252 / activeDays) - 1) * 100, 2) : null;
}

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
  const dayZeroRet = computeDayZeroReturn(points[0]);
  if (dayZeroRet !== null) {
    factor *= 1 + dayZeroRet;
    if (Math.abs(dayZeroRet) > 1e-12 || points.length === 1) activeDays += 1;
  }
  const cumSeries: Array<number | null> = [roundTo((factor - 1) * 100, 2)];
  for (let i = 1; i < points.length; i += 1) {
    const prev = points[i - 1];
    const curr = points[i];
    const dayRet = prev && curr ? computeDayReturn(prev, curr) : null;
    if (dayRet === null) {
      cumSeries.push(null);
      continue;
    }
    factor *= 1 + dayRet;
    activeDays += 1;
    cumSeries.push(roundTo((factor - 1) * 100, 2));
  }
  const twrPct = activeDays > 0 ? roundTo((factor - 1) * 100, 2) : null;
  return {
    twrPct,
    annualizedTwrPct: computeAnnualizedTwrPct(points, activeDays, factor),
    modifiedDietzPct: computeModifiedDietzPct(points),
    cumSeries,
    tradingDays: activeDays,
  };
}

function carinoFactor(rate: number) {
  return Math.abs(rate) < 1e-12 ? 1 : Math.log1p(rate) / rate;
}

function stepCarinoAccumulator(
  acc: { factor: number; active: number; sumLoc: number; sumFx: number },
  r: number,
  denom: number,
  fxBase: number,
): boolean {
  if (r === -1 || denom <= 0.01) return false;
  const cFx = fxBase / denom;
  const k = carinoFactor(r);
  acc.sumFx += k * cFx;
  acc.sumLoc += k * (r - cFx);
  acc.factor *= 1 + r;
  acc.active += 1;
  return true;
}

function collectCarinoSteps(
  points: readonly DailyNavFlowPoint[],
  dailyFxBase: readonly number[],
): Array<{ r: number; denom: number; fxBase: number }> {
  const steps: Array<{ r: number; denom: number; fxBase: number }> = [];
  const first = points[0];
  const r0 = computeDayZeroReturn(first);
  if (first && r0 !== null)
    steps.push({ r: r0, denom: first.netFlow, fxBase: dailyFxBase[0] ?? 0 });
  for (let i = 1; i < points.length; i += 1) {
    const prev = points[i - 1];
    const curr = points[i];
    const r = prev && curr ? computeDayReturn(prev, curr) : null;
    if (prev && curr && r !== null) {
      steps.push({ r, denom: prev.nav + Math.max(0, curr.netFlow), fxBase: dailyFxBase[i] ?? 0 });
    }
  }
  return steps;
}

export function linkFxContributionCarino(
  points: readonly DailyNavFlowPoint[],
  dailyFxBase: readonly number[],
): { localPct: number; fxPct: number } | null {
  const acc = { factor: 1, active: 0, sumLoc: 0, sumFx: 0 };
  for (const step of collectCarinoSteps(points, dailyFxBase)) {
    if (!stepCarinoAccumulator(acc, step.r, step.denom, step.fxBase)) return null;
  }
  if (acc.active === 0 || acc.factor <= 0) return null;
  const bigK = carinoFactor(acc.factor - 1);
  return {
    localPct: roundTo((acc.sumLoc / bigK) * 100, 2),
    fxPct: roundTo((acc.sumFx / bigK) * 100, 2),
  };
}

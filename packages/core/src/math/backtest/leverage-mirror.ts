import { roundTo } from "../valuation-scenarios";

/**
 * Warning-only mirror: what the same return stream would have done at 2× leverage. These are
 * fixed constants, never inputs — the lab cannot be configured to run a levered strategy.
 */
export const MIRROR_LEVERAGE = 2;
export const MIRROR_MAINTENANCE_PCT = 25;
export const MIRROR_HORIZON_DAYS = 252;

export interface LeverageMirror {
  leverage: number;
  maintenancePct: number;
  horizonDays: number;
  /** Max drawdown of the daily-rebalanced 2× path, financed at the risk-free rate. */
  maxDrawdownPct: number;
  /** Underlying drop from entry that triggers a margin call on a static 2× position. */
  marginCallDropPct: number;
  /** Share of historical entry days whose position hit that drop within the horizon. */
  marginCallProbabilityPct: number;
  /** Whether the 2× path was wiped out (equity ≤ 0) at least once. */
  wipedOut: boolean;
}

function leveredDrawdown(returns: readonly number[], rfDaily: number) {
  let w = 1;
  let peak = 1;
  let maxDd = 0;
  let wipedOut = false;
  for (const r of returns) {
    w = Math.max(0, w * (1 + MIRROR_LEVERAGE * r - (MIRROR_LEVERAGE - 1) * rfDaily));
    if (w === 0) wipedOut = true;
    peak = Math.max(peak, w);
    maxDd = Math.min(maxDd, peak > 0 ? w / peak - 1 : -1);
  }
  return { maxDd, wipedOut };
}

/** Static L× position: margin call when equity / position ≤ m, i.e. drop ≥ (1 − Lm)/(L − Lm). */
function marginCallDrop(): number {
  const l = MIRROR_LEVERAGE;
  const m = MIRROR_MAINTENANCE_PCT / 100;
  return (1 - l * m) / (l - l * m);
}

function marginCallShare(wealth: readonly number[], drop: number): number {
  const lastEntry = Math.max(1, wealth.length - MIRROR_HORIZON_DAYS);
  let hits = 0;
  for (let t = 0; t < lastEntry; t += 1) {
    const entry = wealth[t] ?? 1;
    const end = Math.min(wealth.length, t + MIRROR_HORIZON_DAYS + 1);
    let low = entry;
    for (let u = t + 1; u < end; u += 1) low = Math.min(low, wealth[u] ?? low);
    if (entry > 0 && low / entry - 1 <= -drop) hits += 1;
  }
  return hits / lastEntry;
}

export function computeLeverageMirror(
  returns: readonly number[],
  wealth: readonly number[],
  rfDaily: number,
): LeverageMirror {
  const { maxDd, wipedOut } = leveredDrawdown(returns, rfDaily);
  const drop = marginCallDrop();
  return {
    leverage: MIRROR_LEVERAGE,
    maintenancePct: MIRROR_MAINTENANCE_PCT,
    horizonDays: MIRROR_HORIZON_DAYS,
    maxDrawdownPct: roundTo(maxDd * 100, 2),
    marginCallDropPct: roundTo(drop * 100, 2),
    marginCallProbabilityPct: roundTo(marginCallShare(wealth, drop) * 100, 2),
    wipedOut,
  };
}

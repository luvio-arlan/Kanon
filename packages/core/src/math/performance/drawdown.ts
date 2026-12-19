import { roundTo } from "../valuation-scenarios";

export interface DrawdownSummary {
  maxDrawdownPct: number | null;
  peakDate: string | null;
  troughDate: string | null;
  currentDrawdownPct: number | null;
  perDayDrawdownPct: Array<number | null>;
}

function unpricedDrawdown(perDayDrawdownPct: Array<number | null>): DrawdownSummary {
  return {
    maxDrawdownPct: null,
    peakDate: null,
    troughDate: null,
    currentDrawdownPct: null,
    perDayDrawdownPct,
  };
}

export function computeMaxDrawdown(
  points: readonly { date: string; twrCumPct: number | null }[],
): DrawdownSummary {
  let peakVal = 1;
  let peakDate = points[0]?.date ?? null;
  let maxDd = 0;
  let bestPeakDate: string | null = null;
  let bestTroughDate: string | null = null;
  let currentDd = 0;
  let pricedDays = 0;
  const perDayDrawdownPct: Array<number | null> = [];

  for (const pt of points) {
    if (pt.twrCumPct === null) {
      perDayDrawdownPct.push(null);
      continue;
    }
    pricedDays += 1;
    const wealth = 1 + pt.twrCumPct / 100;
    if (wealth >= peakVal) {
      peakVal = wealth;
      peakDate = pt.date;
    }
    const dd = peakVal > 0 ? ((wealth - peakVal) / peakVal) * 100 : 0;
    currentDd = roundTo(dd, 2);
    perDayDrawdownPct.push(currentDd);
    if (dd < maxDd) {
      maxDd = dd;
      bestPeakDate = peakDate;
      bestTroughDate = pt.date;
    }
  }
  if (pricedDays === 0) return unpricedDrawdown(perDayDrawdownPct);
  return {
    maxDrawdownPct: roundTo(maxDd, 2),
    peakDate: bestPeakDate,
    troughDate: bestTroughDate,
    currentDrawdownPct: currentDd,
    perDayDrawdownPct,
  };
}

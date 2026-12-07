import { roundTo } from "../valuation-scenarios";
import { TRADING_DAYS_PER_YEAR } from "./metrics";
import { mean, periodSharpe } from "./stats";

export interface WalkForwardFold {
  trainStart: string;
  trainEnd: string;
  testStart: string;
  testEnd: string;
  /** Index of the config with the best in-sample Sharpe, applied to the next segment. */
  chosen: number;
  inSampleSharpe: number | null;
  outOfSampleSharpe: number | null;
}

export interface WalkForwardReport {
  folds: WalkForwardFold[];
  /** Mean annualized in-sample Sharpe of the chosen configs. */
  inSampleSharpe: number | null;
  /** Annualized Sharpe of the stitched out-of-sample returns of the chosen configs. */
  outOfSampleSharpe: number | null;
}

const MIN_SEGMENT = 40;
const annualize = (sr: number | null) =>
  sr === null ? null : roundTo(sr * Math.sqrt(TRADING_DAYS_PER_YEAR), 2);

function pickBest(series: readonly (readonly number[])[], from: number, to: number) {
  let chosen = 0;
  let best: number | null = null;
  series.forEach((s, i) => {
    const sr = periodSharpe(s.slice(from, to));
    if (sr !== null && (best === null || sr > best)) {
      best = sr;
      chosen = i;
    }
  });
  return { chosen, sharpe: best as number | null };
}

/**
 * Rolling walk-forward: split the sample into `segments` contiguous blocks, pick the best
 * in-sample config on block k and score it untouched on block k + 1.
 */
export function walkForward(
  series: readonly (readonly number[])[],
  dates: readonly string[],
  segments = 6,
): WalkForwardReport | null {
  const length = Math.min(dates.length, ...series.map((s) => s.length));
  const k = Math.min(segments, Math.floor(length / MIN_SEGMENT));
  if (series.length === 0 || k < 2) return null;
  const size = Math.floor(length / k);
  const start = length - size * k;
  const folds: WalkForwardFold[] = [];
  const stitched: number[] = [];
  for (let seg = 0; seg + 1 < k; seg += 1) {
    const trainFrom = start + seg * size;
    const testFrom = trainFrom + size;
    const testTo = testFrom + size;
    const { chosen, sharpe } = pickBest(series, trainFrom, testFrom);
    const oos = (series[chosen] ?? []).slice(testFrom, testTo);
    stitched.push(...oos);
    folds.push({
      trainStart: dates[trainFrom] ?? "",
      trainEnd: dates[testFrom - 1] ?? "",
      testStart: dates[testFrom] ?? "",
      testEnd: dates[testTo - 1] ?? "",
      chosen,
      inSampleSharpe: annualize(sharpe),
      outOfSampleSharpe: annualize(periodSharpe(oos)),
    });
  }
  const isValues = folds.flatMap((f) => (f.inSampleSharpe === null ? [] : [f.inSampleSharpe]));
  return {
    folds,
    inSampleSharpe: isValues.length > 0 ? roundTo(mean(isValues), 2) : null,
    outOfSampleSharpe: annualize(periodSharpe(stitched)),
  };
}

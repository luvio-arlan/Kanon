import { higherMoments, mean, normCdf, normInv, periodSharpe } from "./stats";

const EULER_MASCHERONI = 0.5772156649015329;

export function expectedMaxSharpe(sharpeVariance: number, trials: number): number {
  if (trials < 2 || !(sharpeVariance > 0)) return 0;
  const g = EULER_MASCHERONI;
  return (
    Math.sqrt(sharpeVariance) *
    ((1 - g) * normInv(1 - 1 / trials) + g * normInv(1 - 1 / (trials * Math.E)))
  );
}

export function probabilisticSharpe(params: {
  sharpe: number;
  benchmark: number;
  observations: number;
  skew: number;
  kurtosis: number;
}): number {
  const { sharpe: sr, benchmark, observations: t, skew, kurtosis } = params;
  if (t < 2) return 0.5;
  const denomSq = 1 - skew * sr + ((kurtosis - 1) / 4) * sr * sr;
  if (!(denomSq > 0)) return sr > benchmark ? 1 : 0;
  return normCdf(((sr - benchmark) * Math.sqrt(t - 1)) / Math.sqrt(denomSq));
}

export interface DeflatedSharpeReport {
  deflatedSharpe: number;
  expectedMaxSharpe: number;
  sharpe: number;
  trials: number;
  observations: number;
  skew: number;
  kurtosis: number;
}

export function deflatedSharpe(params: {
  sharpe: number;
  trialSharpes: readonly number[];
  observations: number;
  skew: number;
  kurtosis: number;
}): DeflatedSharpeReport {
  const trials = Math.max(1, params.trialSharpes.length);
  const m = mean(params.trialSharpes);
  const variance =
    params.trialSharpes.length < 2
      ? 0
      : params.trialSharpes.reduce((acc, s) => acc + (s - m) ** 2, 0) /
        (params.trialSharpes.length - 1);
  const sr0 = expectedMaxSharpe(variance, trials);
  return {
    deflatedSharpe: probabilisticSharpe({ ...params, benchmark: sr0 }),
    expectedMaxSharpe: sr0,
    sharpe: params.sharpe,
    trials,
    observations: params.observations,
    skew: params.skew,
    kurtosis: params.kurtosis,
  };
}

export function deflatedSharpeFromReturns(
  excessReturns: readonly number[],
  trialSharpes: readonly number[],
): DeflatedSharpeReport | null {
  const sr = periodSharpe(excessReturns);
  if (sr === null) return null;
  const { skew, kurtosis } = higherMoments(excessReturns);
  return deflatedSharpe({
    sharpe: sr,
    trialSharpes,
    observations: excessReturns.length,
    skew,
    kurtosis,
  });
}

import { higherMoments, mean, normCdf, normInv, periodSharpe } from "./stats";

const EULER_MASCHERONI = 0.5772156649015329;

/**
 * Expected maximum Sharpe ratio among `trials` independent unskilled trials whose Sharpe ratios
 * have variance `sharpeVariance` (Bailey & López de Prado 2014, eq. 9). Per-period units.
 */
export function expectedMaxSharpe(sharpeVariance: number, trials: number): number {
  if (trials < 2 || !(sharpeVariance > 0)) return 0;
  const g = EULER_MASCHERONI;
  return (
    Math.sqrt(sharpeVariance) *
    ((1 - g) * normInv(1 - 1 / trials) + g * normInv(1 - 1 / (trials * Math.E)))
  );
}

/**
 * Probabilistic Sharpe Ratio: P(true SR > benchmark) given the observed per-period SR over
 * `observations` returns with skewness γ3 and (non-excess) kurtosis γ4.
 */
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
  /** Probability that the candidate's true Sharpe exceeds the best of `trials` unskilled tries. */
  deflatedSharpe: number;
  /** Benchmark SR0 = E[max SR] under the null, per period. */
  expectedMaxSharpe: number;
  sharpe: number;
  trials: number;
  observations: number;
  skew: number;
  kurtosis: number;
}

/** Deflated Sharpe Ratio = PSR(SR0) with SR0 from every trial run in the experiment. */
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

/** DSR straight from a candidate's excess returns and the Sharpe ratios of all trials. */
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

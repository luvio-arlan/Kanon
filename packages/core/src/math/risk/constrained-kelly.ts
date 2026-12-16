import { roundTo } from "../valuation-scenarios";
import { jacobiSymmetricEigen } from "./jacobi-eigen";

export interface ConstrainedKellyInput {
  tickers: readonly string[];
  expectedExcessReturns: readonly number[];
  annualCovariance: readonly (readonly number[])[];
  maxSingleWeight?: number;
  kellyFraction?: number;
}

export interface ConstrainedKellyResult {
  weights: Array<{ ticker: string; weightPct: number }>;
  totalInvestedPct: number;
  cashWeightPct: number;
  expectedExcessReturnPct: number;
  expectedVolPct: number;
}

function clampWeight(value: number, maxWeight: number): number {
  return Math.max(0, Math.min(maxWeight, value));
}

function projectToSimplexCap(raw: readonly number[], maxWeight: number): number[] {
  const clamped = raw.map((w) => clampWeight(w, maxWeight));
  const sum = clamped.reduce((a, b) => a + b, 0);
  if (sum <= 1) return clamped;
  let lo = 0;
  let hi = Math.max(0, ...raw);
  for (let iter = 0; iter < 56; iter += 1) {
    const mid = 0.5 * (lo + hi);
    const total = raw.reduce((acc, w) => acc + clampWeight(w - mid, maxWeight), 0);
    if (total > 1) lo = mid;
    else hi = mid;
  }
  const lambda = 0.5 * (lo + hi);
  return raw.map((w) => clampWeight(w - lambda, maxWeight));
}

function computeKellyStepSize(
  annualCovariance: readonly (readonly number[])[],
  riskAversion: number,
): number {
  const { eigenvalues } = jacobiSymmetricEigen(annualCovariance);
  const maxEig = Math.max(0, eigenvalues[0] ?? 0);
  if (maxEig <= 1e-12) return 1;
  return 0.95 / (riskAversion * maxEig);
}

function summarizeKellyPortfolio(
  tickers: readonly string[],
  w: readonly number[],
  expectedExcessReturns: readonly number[],
  annualCovariance: readonly (readonly number[])[],
): ConstrainedKellyResult {
  let expRet = 0;
  let portVar = 0;
  for (let i = 0; i < w.length; i += 1) {
    const wi = w[i] ?? 0;
    expRet += wi * (expectedExcessReturns[i] ?? 0);
    for (let j = 0; j < w.length; j += 1) {
      portVar += wi * (annualCovariance[i]?.[j] ?? 0) * (w[j] ?? 0);
    }
  }
  const totalInvested = w.reduce((a, b) => a + b, 0);
  return {
    weights: tickers.map((ticker, i) => ({
      ticker,
      weightPct: roundTo((w[i] ?? 0) * 100, 1),
    })),
    totalInvestedPct: roundTo(totalInvested * 100, 1),
    cashWeightPct: roundTo(Math.max(0, 1 - totalInvested) * 100, 1),
    expectedExcessReturnPct: roundTo(expRet * 100, 2),
    expectedVolPct: roundTo(Math.sqrt(Math.max(0, portVar)) * 100, 2),
  };
}

function stepKellyWeights(
  w: readonly number[],
  input: ConstrainedKellyInput,
  riskAversion: number,
  stepSize: number,
  maxW: number,
): { next: number[]; maxDiff: number } {
  const n = w.length;
  const raw = w.map((wi, i) => {
    let sigmaWi = 0;
    for (let j = 0; j < n; j += 1) {
      sigmaWi += (input.annualCovariance[i]?.[j] ?? 0) * (w[j] ?? 0);
    }
    return wi + stepSize * ((input.expectedExcessReturns[i] ?? 0) - riskAversion * sigmaWi);
  });
  const next = projectToSimplexCap(raw, maxW);
  let maxDiff = 0;
  for (let i = 0; i < n; i += 1) {
    maxDiff = Math.max(maxDiff, Math.abs((next[i] ?? 0) - (w[i] ?? 0)));
  }
  return { next, maxDiff };
}

export function solveConstrainedMultiAssetKelly(
  input: ConstrainedKellyInput,
): ConstrainedKellyResult {
  const n = input.tickers.length;
  if (n === 0) {
    return {
      weights: [],
      totalInvestedPct: 0,
      cashWeightPct: 100,
      expectedExcessReturnPct: 0,
      expectedVolPct: 0,
    };
  }
  const maxW = Math.max(0.01, Math.min(1, input.maxSingleWeight ?? 0.2));
  const riskAversion = 1 / Math.max(0.1, Math.min(1, input.kellyFraction ?? 0.5));
  const stepSize = computeKellyStepSize(input.annualCovariance, riskAversion);
  let w = Array<number>(n).fill(Math.min(maxW, 1 / n));

  for (let iter = 0; iter < 600; iter += 1) {
    const { next, maxDiff } = stepKellyWeights(w, input, riskAversion, stepSize, maxW);
    w = next;
    if (maxDiff < 1e-10) break;
  }
  return summarizeKellyPortfolio(
    input.tickers,
    w,
    input.expectedExcessReturns,
    input.annualCovariance,
  );
}

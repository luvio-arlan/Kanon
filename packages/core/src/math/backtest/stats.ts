/** Sample statistics and normal-distribution helpers shared by the WP5 honesty checks. */

export function mean(xs: readonly number[]): number {
  if (xs.length === 0) return 0;
  let s = 0;
  for (const x of xs) s += x;
  return s / xs.length;
}

/** Sample standard deviation (n - 1); 0 for fewer than two observations. */
export function sampleStd(xs: readonly number[]): number {
  if (xs.length < 2) return 0;
  const m = mean(xs);
  let ss = 0;
  for (const x of xs) ss += (x - m) ** 2;
  return Math.sqrt(ss / (xs.length - 1));
}

/** Population skewness (γ3) and non-excess kurtosis (γ4, normal = 3). */
export function higherMoments(xs: readonly number[]): { skew: number; kurtosis: number } {
  if (xs.length < 3) return { skew: 0, kurtosis: 3 };
  const m = mean(xs);
  let m2 = 0;
  let m3 = 0;
  let m4 = 0;
  for (const x of xs) {
    const d = x - m;
    m2 += d * d;
    m3 += d * d * d;
    m4 += d * d * d * d;
  }
  m2 /= xs.length;
  m3 /= xs.length;
  m4 /= xs.length;
  if (m2 <= 0) return { skew: 0, kurtosis: 3 };
  return { skew: m3 / m2 ** 1.5, kurtosis: m4 / (m2 * m2) };
}

/** Per-period (non-annualized) Sharpe ratio of excess returns; null when volatility is zero. */
export function periodSharpe(xs: readonly number[], rfPerPeriod = 0): number | null {
  const sd = sampleStd(xs);
  if (!(sd > 1e-12)) return null;
  return (mean(xs) - rfPerPeriod) / sd;
}

/** Standard normal CDF via the Numerical Recipes erfc approximation (|ε| < 1.2e-7). */
export function normCdf(x: number): number {
  const z = Math.abs(x) / Math.SQRT2;
  const t = 1 / (1 + 0.5 * z);
  const poly =
    -z * z -
    1.26551223 +
    t *
      (1.00002368 +
        t *
          (0.37409196 +
            t *
              (0.09678418 +
                t *
                  (-0.18628806 +
                    t *
                      (0.27886807 +
                        t *
                          (-1.13520398 +
                            t * (1.48851587 + t * (-0.82215223 + t * 0.17087277))))))));
  const erfc = t * Math.exp(poly);
  return x >= 0 ? 1 - erfc / 2 : erfc / 2;
}

const ACKLAM_A = [-39.69683028665376, 220.9460984245205, -275.9285104469687, 138.357751867269];
const ACKLAM_A5 = [-30.66479806614716, 2.506628277459239] as const;
const ACKLAM_B = [-54.47609879822406, 161.5858368580409, -155.6989798598866, 66.80131188771972];
const ACKLAM_B5 = -13.28068155288572;
const ACKLAM_C = [
  -0.007784894002430293, -0.3223964580411365, -2.400758277161838, -2.549732539343734,
];
const ACKLAM_C5 = [4.374664141464968, 2.938163982698783] as const;
const ACKLAM_D = [0.007784695709041462, 0.3224671290700398, 2.445134137142996, 3.754408661907416];

function horner(coeffs: readonly number[], x: number): number {
  let acc = 0;
  for (const c of coeffs) acc = acc * x + c;
  return acc;
}

function acklamTail(p: number): number {
  const q = Math.sqrt(-2 * Math.log(p));
  return horner([...ACKLAM_C, ...ACKLAM_C5], q) / horner([...ACKLAM_D, 1], q);
}

/** Inverse standard normal CDF (Acklam, relative error < 1.2e-9). */
export function normInv(p: number): number {
  if (!(p > 0 && p < 1)) return p <= 0 ? Number.NEGATIVE_INFINITY : Number.POSITIVE_INFINITY;
  const pLow = 0.02425;
  if (p < pLow) return acklamTail(p);
  if (p > 1 - pLow) return -acklamTail(1 - p);
  const q = p - 0.5;
  const r = q * q;
  return (q * horner([...ACKLAM_A, ...ACKLAM_A5], r)) / horner([...ACKLAM_B, ACKLAM_B5, 1], r);
}

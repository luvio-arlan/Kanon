/**
 * Probability of Backtest Overfitting via Combinatorially Symmetric Cross-Validation
 * (Bailey, Borwein, López de Prado & Zhu 2017). Input: one daily-return series per trial config.
 */

interface BlockStats {
  n: number;
  sum: number;
  sumSq: number;
}

export interface PboReport {
  /** Share of IS/OOS splits where the in-sample winner ranks at or below the OOS median. */
  pbo: number;
  combinations: number;
  blocks: number;
  configs: number;
}

function blockStats(series: readonly number[], bounds: readonly [number, number][]): BlockStats[] {
  return bounds.map(([from, to]) => {
    let sum = 0;
    let sumSq = 0;
    for (let t = from; t < to; t += 1) {
      const r = series[t] ?? 0;
      sum += r;
      sumSq += r * r;
    }
    return { n: to - from, sum, sumSq };
  });
}

function sharpeOf(stats: readonly BlockStats[], picks: readonly number[]): number {
  let n = 0;
  let sum = 0;
  let sumSq = 0;
  for (const b of picks) {
    const s = stats[b];
    if (!s) continue;
    n += s.n;
    sum += s.sum;
    sumSq += s.sumSq;
  }
  if (n < 2) return Number.NEGATIVE_INFINITY;
  const m = sum / n;
  const variance = (sumSq - n * m * m) / (n - 1);
  return variance > 1e-18 ? m / Math.sqrt(variance) : Number.NEGATIVE_INFINITY;
}

/** All size-k subsets of {0..n-1}, in lexicographic order. */
export function combinations(n: number, k: number): number[][] {
  const out: number[][] = [];
  const walk = (start: number, acc: number[]) => {
    if (acc.length === k) {
      out.push([...acc]);
      return;
    }
    for (let i = start; i <= n - (k - acc.length); i += 1) walk(i + 1, [...acc, i]);
  };
  walk(0, []);
  return out;
}

function argmax(xs: readonly number[]): number {
  let best = 0;
  for (let i = 1; i < xs.length; i += 1) if ((xs[i] ?? -1e300) > (xs[best] ?? -1e300)) best = i;
  return best;
}

/** Relative OOS rank ω ∈ (0, 1) of config `pick`, ties counted half. */
function relativeRank(oos: readonly number[], pick: number): number {
  const v = oos[pick] ?? 0;
  let below = 0;
  for (let j = 0; j < oos.length; j += 1) {
    if (j === pick) continue;
    const o = oos[j] ?? 0;
    if (o < v) below += 1;
    else if (o === v) below += 0.5;
  }
  return (below + 1) / (oos.length + 1);
}

export function probabilityOfBacktestOverfitting(
  series: readonly (readonly number[])[],
  blocks = 10,
): PboReport | null {
  const configs = series.length;
  const length = Math.min(...series.map((s) => s.length));
  const s = blocks - (blocks % 2);
  if (configs < 2 || s < 2 || length < s * 5) return null;
  const size = Math.floor(length / s);
  const offset = length - size * s;
  const bounds = Array.from(
    { length: s },
    (_, b) => [offset + b * size, offset + (b + 1) * size] as [number, number],
  );
  const stats = series.map((x) => blockStats(x, bounds));
  const splits = combinations(s, s / 2);
  let overfit = 0;
  for (const isBlocks of splits) {
    const oosBlocks = bounds.map((_, b) => b).filter((b) => !isBlocks.includes(b));
    const winner = argmax(stats.map((st) => sharpeOf(st, isBlocks)));
    const omega = relativeRank(
      stats.map((st) => sharpeOf(st, oosBlocks)),
      winner,
    );
    if (Math.log(omega / (1 - omega)) <= 0) overfit += 1;
  }
  return { pbo: overfit / splits.length, combinations: splits.length, blocks: s, configs };
}

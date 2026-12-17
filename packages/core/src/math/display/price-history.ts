export interface PricePoint {
  label: string;
  price: number;
}

const MAX_STITCH_JUMP = 0.35;

export function stitchLatestPrice<T extends PricePoint>(
  history: readonly T[],
  latest: { label: string; price: number },
): readonly T[] | null {
  const last = history.at(-1);
  if (!last || last.price <= 0 || latest.price <= 0) return null;
  if (Math.abs(latest.price / last.price - 1) > MAX_STITCH_JUMP) return null;
  return history.map((pt, idx) => (idx === history.length - 1 ? { ...pt, ...latest } : pt));
}

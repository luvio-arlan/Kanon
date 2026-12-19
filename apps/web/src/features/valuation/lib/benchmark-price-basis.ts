const STALE_TOLERANCE_PCT = 1;

export function isBenchmarkPriceStale(basis: number | null, current: number): boolean {
  if (basis === null || !Number.isFinite(basis) || basis <= 0) return false;
  if (!Number.isFinite(current) || current <= 0) return false;
  return (Math.abs(current - basis) / basis) * 100 > STALE_TOLERANCE_PCT;
}

export function benchmarkRequestUrl(ticker: string, price: number | null): string {
  const base = `/api/market/benchmarks?ticker=${encodeURIComponent(ticker)}`;
  return price !== null && Number.isFinite(price) && price > 0 ? `${base}&price=${price}` : base;
}

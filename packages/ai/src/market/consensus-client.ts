import { roundTo, type SecSnapshot, type StreetConsensus, todayIsoUtc } from "@kanon/core";
import { z } from "zod";
import type { MarketAdapterCredentials } from "./types";

const TTL_MS = 6 * 60 * 60 * 1000;
const MAX_CACHE = 300;
const PERIOD_LIMIT = 30;
const cache = new Map<string, { expiresAt: number; rows: EstimateRow[] }>();

const EstimateRowSchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}/),
  revenueAvg: z.number().finite().nullable().optional(),
  epsAvg: z.number().finite().nullable().optional(),
  numAnalystsEps: z.number().int().nonnegative().nullable().optional(),
});
type EstimateRow = z.infer<typeof EstimateRowSchema>;

export function buildUnavailableConsensus(): StreetConsensus {
  return {
    source: "unavailable",
    fy1RevenueB: null,
    fy2RevenueB: null,
    fy1Eps: null,
    fy2Eps: null,
    impliedForwardPe: null,
    revenueGrowthPct: null,
    epsGrowthPct: null,
    revisionTrend: "unknown",
  };
}

function resolveFmpKey(creds?: MarketAdapterCredentials): string | null {
  if (creds?.provider === "fmp" && creds.apiKey?.trim()) return creds.apiKey.trim();
  if (creds?.apiKey?.trim()) return null;
  return process.env.FMP_API_KEY?.trim() || null;
}

const known = (value: number | null | undefined): number | null => (value ? value : null);
const inBillions = (value: number | null) => (value === null ? null : roundTo(value / 1e9, 2));

function growthPct(from: number | null, to: number | null): number | null {
  return from !== null && to !== null && from > 0 ? roundTo((to / from - 1) * 100, 1) : null;
}

export function summarizeEstimates(
  rows: readonly EstimateRow[],
  currentPrice: number,
  today: string,
): StreetConsensus {
  const ahead = rows
    .filter((r) => r.date.slice(0, 10) > today && (known(r.epsAvg) ?? known(r.revenueAvg)) !== null)
    .sort((a, b) => a.date.localeCompare(b.date));
  const [fy1, fy2] = ahead;
  if (!fy1) return buildUnavailableConsensus();
  const eps1 = known(fy1.epsAvg);
  const eps2 = known(fy2?.epsAvg);
  const revenue1 = known(fy1.revenueAvg);
  const revenue2 = known(fy2?.revenueAvg);
  return {
    source: "live-market",
    fy1PeriodEnd: fy1.date.slice(0, 10),
    analystCount: fy1.numAnalystsEps ?? null,
    fy1RevenueB: inBillions(revenue1),
    fy2RevenueB: inBillions(revenue2),
    fy1Eps: eps1 === null ? null : roundTo(eps1, 2),
    fy2Eps: eps2 === null ? null : roundTo(eps2, 2),
    impliedForwardPe:
      eps1 !== null && eps1 > 0 && currentPrice > 0 ? roundTo(currentPrice / eps1, 1) : null,
    revenueGrowthPct: growthPct(revenue1, revenue2),
    epsGrowthPct: growthPct(eps1, eps2),
    revisionTrend: "unknown",
  };
}

async function loadRows(
  ticker: string,
  key: string,
  fetchImpl: typeof fetch,
): Promise<EstimateRow[]> {
  const url = `https://financialmodelingprep.com/stable/analyst-estimates?symbol=${encodeURIComponent(ticker)}&period=annual&page=0&limit=${PERIOD_LIMIT}&apikey=${encodeURIComponent(key)}`;
  const res = await fetchImpl(url, { signal: AbortSignal.timeout(4500) });
  if (!res.ok) return [];
  const parsed = z.array(EstimateRowSchema).safeParse(await res.json());
  return parsed.success ? parsed.data : [];
}

export async function fetchStreetConsensus(params: {
  ticker: string;
  currentPrice: number;
  secSnapshot: SecSnapshot | null;
  creds?: MarketAdapterCredentials;
  fetchImpl?: typeof fetch;
}): Promise<StreetConsensus> {
  const { ticker, currentPrice, secSnapshot, creds, fetchImpl = fetch } = params;
  const key = resolveFmpKey(creds);
  const reportsInUsd = secSnapshot !== null && (secSnapshot.reportingCurrency ?? "USD") === "USD";
  if (!key || !reportsInUsd) return buildUnavailableConsensus();
  const hit = cache.get(ticker);
  if (hit && hit.expiresAt > Date.now() && !creds?.apiKey)
    return summarizeEstimates(hit.rows, currentPrice, todayIsoUtc());
  const rows = await loadRows(ticker, key, fetchImpl).catch(() => []);
  if (rows.length > 0 && !creds?.apiKey) {
    if (cache.size >= MAX_CACHE) cache.clear();
    cache.set(ticker, { expiresAt: Date.now() + TTL_MS, rows });
  }
  return summarizeEstimates(rows, currentPrice, todayIsoUtc());
}

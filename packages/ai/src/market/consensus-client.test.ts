import type { SecSnapshot } from "@kanon/core";
import { afterEach, describe, expect, it, vi } from "vitest";
import { fetchStreetConsensus, summarizeEstimates } from "./consensus-client";

const ROWS = [
  { date: "2029-09-27", revenueAvg: 0, epsAvg: 0, numAnalystsEps: 0 },
  { date: "2028-09-27", revenueAvg: 550e9, epsAvg: 11, numAnalystsEps: 12 },
  { date: "2027-09-27", revenueAvg: 500e9, epsAvg: 10, numAnalystsEps: 30 },
  { date: "2026-09-27", revenueAvg: 450e9, epsAvg: 8, numAnalystsEps: 28 },
];
const usdFiler = { reportingCurrency: "USD" } as SecSnapshot;
const creds = { provider: "fmp" as const, apiKey: "test-key" };
const respond = (body: unknown, status = 200) =>
  vi.fn(async () => new Response(JSON.stringify(body), { status })) as unknown as typeof fetch;

afterEach(() => vi.unstubAllEnvs());

describe("summarizeEstimates", () => {
  it("uses the next two unreported fiscal years and says which year FY1 is", () => {
    expect(summarizeEstimates(ROWS, 200, "2026-12-29")).toMatchObject({
      source: "live-market",
      fy1PeriodEnd: "2027-09-27",
      analystCount: 30,
      fy1RevenueB: 500,
      fy2RevenueB: 550,
      fy1Eps: 10,
      fy2Eps: 11,
      impliedForwardPe: 20,
      revenueGrowthPct: 10,
      epsGrowthPct: 10,
    });
  });

  it("gives no multiple or growth on a loss and no figure for an empty year", () => {
    const loss = summarizeEstimates(
      [{ date: "2027-12-31", revenueAvg: 2e9, epsAvg: -1.2 }, ROWS[0] as (typeof ROWS)[number]],
      50,
      "2026-12-29",
    );
    expect(loss).toMatchObject({ fy1Eps: -1.2, impliedForwardPe: null, epsGrowthPct: null });
    expect(loss.fy2RevenueB).toBeNull();
    expect(summarizeEstimates([], 50, "2026-12-29").source).toBe("unavailable");
  });
});

describe("fetchStreetConsensus", () => {
  const base = { ticker: "AAPL", currentPrice: 200, secSnapshot: usdFiler };

  it("works as soon as an FMP key is supplied", async () => {
    const fetchImpl = respond(ROWS);
    const result = await fetchStreetConsensus({ ...base, creds, fetchImpl });
    expect(result.source).toBe("live-market");
    expect(fetchImpl).toHaveBeenCalledOnce();
  });

  it("stays unavailable without a key, for another vendor's key and for non-USD filers", async () => {
    vi.stubEnv("FMP_API_KEY", "");
    const fetchImpl = respond(ROWS);
    const attempts = [
      { ...base },
      { ...base, creds: { provider: "polygon" as const, apiKey: "other" } },
      { ...base, creds, secSnapshot: { reportingCurrency: "TWD" } as SecSnapshot },
    ];
    for (const attempt of attempts)
      expect((await fetchStreetConsensus({ ...attempt, fetchImpl })).source).toBe("unavailable");
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("falls back to unavailable on a refused plan or an unexpected body", async () => {
    for (const fetchImpl of [respond({ message: "upgrade" }, 402), respond({ rows: [] })])
      expect((await fetchStreetConsensus({ ...base, creds, fetchImpl })).source).toBe(
        "unavailable",
      );
  });
});

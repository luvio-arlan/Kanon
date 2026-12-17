import assert from "node:assert/strict";

export const PRIVATE_FISCAL_YEAR = "FY2025-HKD";

export async function verifyPrivateManualFacts({ fetchJson, nvdaId, cookieA, cookieB }) {
  const annual = {
    fiscalYear: PRIVATE_FISCAL_YEAR,
    revenue: 100e9,
    grossProfit: null,
    grossMarginPct: 52.5,
    netIncome: 0,
    freeCashFlow: null,
    operatingCashFlow: null,
    capex: null,
    dilutedEps: -1.25,
    dilutedShares: 9.3e9,
  };
  const manual = await fetchJson(
    "/api/sec/NVDA",
    {
      method: "PUT",
      body: JSON.stringify({
        entityName: "Private HKD",
        reportingCurrency: "HKD",
        valueBasis: "native",
        fxToUsd: 0.128,
        annuals: [annual],
      }),
    },
    cookieA,
  );
  assert.equal(manual.status, 200);
  assert.equal(manual.data.snapshot.facts[0].valueFormatted, "HK$100.0B");
  const other = await fetchJson("/api/sec/NVDA", {}, cookieB);
  assert.equal(other.status, 200);
  assert.ok(!JSON.stringify(other.data).includes(annual.fiscalYear));
  const copilot = await fetchJson(
    "/api/ai/copilot",
    { method: "POST", body: JSON.stringify({ action: "earnings_digest", thesisId: nvdaId }) },
    cookieA,
  );
  assert.equal(copilot.status, 200);
  assert.equal(copilot.data.action, "earnings_digest");
  assert.ok(copilot.data.data.guidanceSummary.includes("HK$100.0B（FY2025-HKD）"));
  assert.deepEqual(copilot.data.data.quotesWithAnchors, []);
  assert.ok(copilot.data.data.guidanceSummary.includes("非指引"));
  const peer = await fetchJson(
    "/api/sec/AMD",
    {
      method: "PUT",
      body: JSON.stringify({
        entityName: "Private Peer A",
        reportingCurrency: "HKD",
        valueBasis: "native",
        fxToUsd: 0.128,
        annuals: [{ ...annual, fiscalYear: "FY2025-PEER" }],
      }),
    },
    cookieA,
  );
  assert.equal(peer.status, 200);
  const benchA = await fetchJson("/api/market/benchmarks?ticker=NVDA&price=120", {}, cookieA);
  const benchB = await fetchJson("/api/market/benchmarks?ticker=NVDA&price=120", {}, cookieB);
  assert.equal(benchA.status, 200);
  assert.equal(benchB.status, 200);
  assert.ok(
    benchA.data.peers.some((p) => p.ticker === "AMD" && p.companyName === "Private Peer A"),
  );
  assert.ok(!benchB.data.peers.some((p) => p.companyName === "Private Peer A"));
}

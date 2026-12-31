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
    operatingCashFlow: 15e9,
    capex: 6e9,
    dilutedEps: -1.25,
    dilutedShares: 9.3e9,
  };
  for (const fields of [
    { reportingCurrency: "HKD" },
    { reportingCurrency: "USD", fxToUsd: 0.128 },
    { annuals: [annual, { ...annual, fiscalYear: "FY25" }] },
  ]) {
    const result = await fetchJson(
      "/api/sec/NVDA",
      {
        method: "PUT",
        body: JSON.stringify({
          entityName: "Invalid financials",
          valueBasis: "native",
          annuals: [annual],
          ...fields,
        }),
      },
      cookieA,
    );
    assert.equal(result.status, 400);
  }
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
  await verifyConcurrentSaves(fetchJson, cookieA, manual.data.snapshot, annual);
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
async function verifyConcurrentSaves(fetchJson, cookie, snapshot, annual) {
  const { source, fetchedAt } = snapshot;
  const write = (netIncome) =>
    fetchJson(
      "/api/sec/NVDA",
      {
        method: "PUT",
        body: JSON.stringify({
          entityName: "Private HKD",
          reportingCurrency: "HKD",
          valueBasis: "native",
          fxToUsd: 0.128,
          expectedSnapshot: { source, fetchedAt },
          annuals: [{ ...annual, netIncome, operatingCashFlow: null, capex: null }],
        }),
      },
      cookie,
    );
  const results = await Promise.all([write(1e9), write(2e9)]);
  assert.deepEqual(results.map((r) => r.status).sort(), [200, 409]);
  const accepted = results.find((r) => r.status === 200).data.snapshot;
  const latest = await fetchJson("/api/sec/NVDA", {}, cookie);
  assert.equal(latest.status, 200);
  assert.equal(latest.data.snapshot.fetchedAt, accepted.fetchedAt);
  const saved = latest.data.snapshot.annuals.at(-1);
  assert.equal(saved.netIncome, accepted.annuals.at(-1).netIncome);
  assert.equal(saved.operatingCashFlow, 15e9 * 0.128);
  assert.equal(saved.capex, 6e9 * 0.128);
}

import assert from "node:assert/strict";

const REASON = "尚未设定三情景";
const PLACEHOLDER_TARGET = "134.40";

async function exportText(base, path, cookie) {
  const res = await fetch(`${base}${path}`, { headers: { Cookie: cookie } });
  assert.equal(res.status, 200);
  return res.text();
}

export async function verifyUnsetScenarioContracts({ BASE, fetchJson }, cookie) {
  const created = await fetchJson(
    "/api/theses",
    {
      method: "POST",
      body: JSON.stringify({
        ticker: "ASML",
        companyName: "阿斯麦",
        sectorTag: "光刻机",
        currentPrice: 134.42,
      }),
    },
    cookie,
  );
  assert.equal(created.status, 201);
  const { id, hypotheses } = created.data.thesis;
  const [{ id: hypothesisId, title }] = hypotheses;
  const reviewed = await fetchJson(
    `/api/theses/${id}/reviews`,
    {
      method: "POST",
      body: JSON.stringify({
        quarterLabel: "FY26 Q1",
        summary: "订单能见度延长",
        hypothesisVerdicts: [{ hypothesisId, title, verdict: "unchanged", evidence: "订单不变" }],
        applyStatusUpdates: false,
      }),
    },
    cookie,
  );
  assert.equal(reviewed.status, 201);
  assert.equal(reviewed.data.review.baseTargetAtReview, null);

  const portfolio = await fetchJson("/api/mcp/context", {}, cookie);
  assert.equal(portfolio.status, 200);
  const row = portfolio.data.theses.find((t) => t.id === id);
  assert.equal(row.baseTargetPrice, null);
  assert.equal(row.baseCagrPct, null);
  assert.equal(row.scenarioGap, REASON);

  const single = await fetchJson("/api/mcp/context?ticker=ASML", {}, cookie);
  assert.equal(single.status, 200);
  for (const valuation of [single.data.thesis.valuation, single.data.liveValuation]) {
    assert.equal(valuation.scenarioGap, REASON);
    assert.equal(valuation.base.targetPrice, null);
    assert.equal(valuation.base.cagrPct, null);
  }
  const [review] = single.data.quarterlyReviews;
  assert.equal(review.baseTargetAtReview, null);
  assert.equal(review.scenarioGap, REASON);
  assert.equal(single.data.expectations.impliedEpsAtBasePe, null);

  const texts = await Promise.all([
    exportText(BASE, `/api/export/thesis/${id}?format=md`, cookie),
    exportText(BASE, `/api/export/thesis/${id}?format=gdoc`, cookie),
    exportText(BASE, "/api/export/portfolio", cookie).then((csv) =>
      csv.split("\n").find((line) => line.includes("ASML")),
    ),
  ]);
  for (const text of texts) {
    assert.ok(text.includes(`—（${REASON}）`));
    assert.ok(!text.includes(PLACEHOLDER_TARGET));
  }

  const removed = await fetchJson(`/api/theses/${id}`, { method: "DELETE" }, cookie);
  assert.equal(removed.status, 200);
}

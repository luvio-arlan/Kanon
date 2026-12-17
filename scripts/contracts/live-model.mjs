import assert from "node:assert/strict";

const liveInputs = {
  waccPct: 9.2,
  initialRevenueGrowthPct: 12,
  initialEbitMarginPct: 32,
  priceAsOf: "2026-01-15",
  assumptionMeta: {
    model: { owner: "研究组", note: "基准情景", updatedAt: "2026-01-15T12:00:00Z" },
  },
};

function postModel(fetchJson, id, cookie, modelKind = "live_model", outputs = {}) {
  return fetchJson(
    `/api/theses/${id}/model-versions`,
    { method: "POST", body: JSON.stringify({ modelKind, liveInputs, outputs }) },
    cookie,
  );
}

async function verifyLiveSnapshots(fetchJson, id, cookie) {
  const csrfBlocked = await fetchJson(
    `/api/theses/${id}/model-versions`,
    {
      method: "POST",
      headers: { Origin: "https://evil.example" },
      body: JSON.stringify({ modelKind: "live_model", liveInputs }),
    },
    cookie,
  );
  assert.equal(csrfBlocked.status, 403);

  const live = await postModel(fetchJson, id, cookie, "live_model", { fairValuePerShare: 999999 });
  assert.equal(live.status, 201, JSON.stringify(live.data));
  const { version } = live.data;
  assert.equal(version.versionNum, 2);
  assert.equal(version.outputs.serverRecomputed, true);
  assert.equal(version.outputs.formulaVersion, "live-model/1");
  assert.equal(version.outputs.currency, "USD");
  assert.notEqual(version.outputs.fairValuePerShare, 999999);
  assert.ok(version.outputs.fairValuePerShare > 0);
  assert.ok(version.outputs.weightedTargetPrice > 0);
  assert.deepEqual(version.inputs.liveInputs.assumptionMeta, liveInputs.assumptionMeta);

  const legacy = await postModel(fetchJson, id, cookie, "fcff_dcf", { fairValuePerShare: 888888 });
  assert.equal(legacy.status, 201);
  assert.equal(legacy.data.version.outputs.serverRecomputed, true);
  assert.equal(legacy.data.version.outputs.fairValuePerShare, version.outputs.fairValuePerShare);
  assert.notEqual(legacy.data.version.outputs.fairValuePerShare, 888888);
  return version.id;
}

async function verifyBlockedTemplate(fetchJson, cookie, ticker, sectorTag, code) {
  const created = await fetchJson(
    "/api/theses",
    {
      method: "POST",
      body: JSON.stringify({ ticker, sectorTag, currentPrice: 100, companyName: ticker }),
    },
    cookie,
  );
  assert.equal(created.status, 201);
  const id = created.data.thesis.id;
  try {
    const result = await postModel(fetchJson, id, cookie);
    assert.equal(result.status, 422, JSON.stringify(result.data));
    assert.equal(result.data.code, code);
    if (ticker === "JPM") {
      const xlsx = await fetchJson(`/api/export/thesis/${id}?format=xlsx`, {}, cookie);
      assert.equal(xlsx.status, 422);
      assert.equal(xlsx.data.code, code);
    }
  } finally {
    const removed = await fetchJson(`/api/theses/${id}`, { method: "DELETE" }, cookie);
    assert.equal(removed.status, 200);
  }
}

async function verifyWorkbookExport(base, createdId, id, versionId, cookieA, cookieB) {
  const url = `${base}/api/export/thesis/${id}?format=xlsx`;
  const specificUrl = `${url}&versionId=${encodeURIComponent(versionId)}`;
  const crossThesisUrl = `${base}/api/export/thesis/${createdId}?format=xlsx&versionId=${encodeURIComponent(versionId)}`;
  const headers = { Cookie: cookieA };
  const [latest, specific, crossThesis, otherLatest, otherVersion, anonymous] = await Promise.all([
    fetch(url, { headers }),
    fetch(specificUrl, { headers }),
    fetch(crossThesisUrl, { headers }),
    fetch(url, { headers: { Cookie: cookieB } }),
    fetch(specificUrl, { headers: { Cookie: cookieB } }),
    fetch(url),
  ]);
  assert.equal(crossThesis.status, 404);
  assert.equal(otherLatest.status, 404);
  assert.equal(otherVersion.status, 404);
  assert.equal(anonymous.status, 401);
  assert.equal(
    latest.headers.get("content-type"),
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  );
  assert.match(latest.headers.get("cache-control") ?? "", /no-store/);
  assert.match(latest.headers.get("content-disposition") ?? "", /\.xlsx/);
  for (const response of [latest, specific]) {
    assert.equal(response.status, 200);
    assert.equal(response.headers.get("x-content-type-options"), "nosniff");
    const bytes = new Uint8Array(await response.arrayBuffer());
    assert.deepEqual([...bytes.subarray(0, 4)], [0x50, 0x4b, 0x03, 0x04]);
    assert.ok(bytes.length > 2000);
  }
}

export async function verifyLiveModelAndXlsx(ctx, createdId, nvdaId, cookieA, cookieB) {
  for (const spoofedOutputs of [
    { fairValuePerShare: 999999, serverRecomputed: true },
    { fairValuePerShare: 999999, formulaVersion: "live-model/1" },
  ]) {
    const spoofed = await ctx.fetchJson(
      `/api/theses/${nvdaId}/model-versions`,
      {
        method: "POST",
        body: JSON.stringify({
          label: "Spoofed",
          modelKind: "fcff_dcf",
          inputs: { waccPct: 9 },
          outputs: spoofedOutputs,
        }),
      },
      cookieA,
    );
    assert.equal(spoofed.status, 400);
    assert.equal(spoofed.data.code, "SPOOFED_SERVER_FLAG");
  }

  const versionsBefore = await ctx.fetchJson(`/api/theses/${nvdaId}/model-versions`, {}, cookieA);
  const legacyId = versionsBefore.data.versions.find((v) => v.versionNum === 1)?.id;
  assert.ok(legacyId);
  const legacyExport = await ctx.fetchJson(
    `/api/export/thesis/${nvdaId}?format=xlsx&versionId=${encodeURIComponent(legacyId)}`,
    {},
    cookieA,
  );
  assert.equal(legacyExport.status, 422);
  assert.equal(legacyExport.data.code, "LEGACY_VERSION_NOT_EXPORTABLE");

  const versionId = await verifyLiveSnapshots(ctx.fetchJson, nvdaId, cookieA);
  await verifyWorkbookExport(ctx.BASE, createdId, nvdaId, versionId, cookieA, cookieB);
  const beforeThesis = await ctx.fetchJson(`/api/theses/${nvdaId}`, {}, cookieA);
  const origPrice = beforeThesis.data.thesis.currentPrice;
  const shiftedPrice = origPrice + 25;
  try {
    const patch = await ctx.fetchJson(
      `/api/theses/${nvdaId}`,
      {
        method: "PATCH",
        body: JSON.stringify({ step: "price_anchor", currentPrice: shiftedPrice }),
      },
      cookieA,
    );
    assert.equal(patch.status, 200);
    const frozenRes = await fetch(
      `${ctx.BASE}/api/export/thesis/${nvdaId}?format=xlsx&versionId=${encodeURIComponent(versionId)}`,
      { headers: { Cookie: cookieA } },
    );
    assert.equal(frozenRes.status, 200);
    const frozenText = Buffer.from(await frozenRes.arrayBuffer()).toString("utf8");
    assert.ok(
      frozenText.includes(`<c r="B8"><v>${origPrice}</v></c>`),
      `Expected frozen snapshot price ${origPrice} in historical version XLSX`,
    );
  } finally {
    await ctx.fetchJson(
      `/api/theses/${nvdaId}`,
      { method: "PATCH", body: JSON.stringify({ step: "price_anchor", currentPrice: origPrice }) },
      cookieA,
    );
  }
  const missing = await postModel(ctx.fetchJson, createdId, cookieA);
  assert.equal(missing.status, 422);
  assert.equal(missing.data.code, "MISSING_SEC_BASE");
  await verifyBlockedTemplate(ctx.fetchJson, cookieA, "JPM", "商业银行", "TEMPLATE_INAPPLICABLE");
  const putNoBs = await ctx.fetchJson(
    "/api/sec/NOBS",
    {
      method: "PUT",
      body: JSON.stringify({
        entityName: "No Balance Sheet Corp",
        reportingCurrency: "USD",
        fxToUsd: 1,
        adrRatio: 1,
        annuals: [
          {
            fiscalYear: "FY2025",
            revenue: 12e9,
            grossProfit: 7e9,
            grossMarginPct: 58.3,
            netIncome: 3.2e9,
            operatingCashFlow: 4.1e9,
            capex: 0.9e9,
            freeCashFlow: 3.2e9,
            dilutedEps: 2.8,
            dilutedShares: 1e9,
            cashAndEquiv: 2e9,
            totalDebt: null,
          },
        ],
      }),
    },
    cookieA,
  );
  assert.equal(putNoBs.status, 200);
  await verifyBlockedTemplate(ctx.fetchJson, cookieA, "NOBS", "工业", "MISSING_BALANCE_SHEET");
}

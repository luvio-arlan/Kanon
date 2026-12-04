import assert from "node:assert/strict";

const IBKR_SAMPLE_XML = `<?xml version="1.0" encoding="UTF-8"?>
<FlexQueryResponse>
  <FlexStatements>
    <FlexStatement accountId="U123456">
      <CashTransactions>
        <CashTransaction transactionID="C9001" type="Deposits/Withdrawals" amount="5000" currency="USD" dateTime="20250102" />
      </CashTransactions>
      <Trades>
        <Trade ibExecID="E9001" symbol="NVDA" buySell="BUY" quantity="10" tradePrice="100" ibCommission="-2" currency="USD" tradeDate="20250103" />
      </Trades>
      <OpenPositions>
        <OpenPosition symbol="NVDA" position="10" />
      </OpenPositions>
      <CashReport>
        <CashReportCurrency currency="BASE_SUMMARY" endingCash="3998" commissions="-2" />
      </CashReport>
    </FlexStatement>
  </FlexStatements>
</FlexQueryResponse>`;

async function callMcpTool(fetchJson, pat, id, name, args) {
  const res = await fetchJson("/api/mcp", {
    method: "POST",
    headers: { Authorization: `Bearer ${pat}` },
    body: JSON.stringify({
      jsonrpc: "2.0",
      id,
      method: "tools/call",
      params: { name, arguments: args },
    }),
  });
  assert.equal(res.status, 200);
  const payload = JSON.parse(res.data.result.content[0].text);
  return { isError: Boolean(res.data.result.isError), payload };
}

export async function verifyWaveW2McpV3({
  fetchJson,
  createdId,
  nvdaId,
  cookieA,
  cookieB,
  pat,
  rwPat,
}) {
  const today = new Date().toISOString().slice(0, 10);

  // 1. read_dossier_as_of (read scope + historical cutoff + tenant isolation)
  const asOfNow = await callMcpTool(fetchJson, pat, 401, "read_dossier_as_of", {
    ticker: "NVDA",
    asOfDate: today,
  });
  assert.equal(asOfNow.isError, false);
  assert.equal(asOfNow.payload.ticker, "NVDA");
  assert.equal(asOfNow.payload.noRevisionBeforeDate, false);
  assert.ok(asOfNow.payload.revisionAsOf?.id);
  assert.ok(Array.isArray(asOfNow.payload.pitFacts));

  const asOfPast = await callMcpTool(fetchJson, pat, 402, "read_dossier_as_of", {
    ticker: "NVDA",
    asOfDate: "2020-01-01",
  });
  assert.equal(asOfPast.isError, false);
  assert.equal(asOfPast.payload.noRevisionBeforeDate, true);
  assert.equal(asOfPast.payload.revisionAsOf, null);

  const patBRes = await fetchJson(
    "/api/auth/tokens",
    { method: "POST", body: JSON.stringify({ name: "TenantB MCP", expiresInDays: 7 }) },
    cookieB,
  );
  assert.equal(patBRes.status, 201);
  const patB = patBRes.data.plaintextToken;
  const crossTenantAsOf = await callMcpTool(fetchJson, patB, 403, "read_dossier_as_of", {
    ticker: "AVGO",
    asOfDate: today,
  });
  assert.equal(crossTenantAsOf.isError, true, "Tenant B must not read Tenant A dossier via MCP");

  // 2. diff_thesis_versions (read scope + structured diff + cross-thesis IDOR blocked)
  const [avgoRevs, nvdaRevs] = await Promise.all([
    fetchJson(`/api/theses/${createdId}/revisions`, {}, cookieA),
    fetchJson(`/api/theses/${nvdaId}/revisions`, {}, cookieA),
  ]);
  assert.equal(avgoRevs.status, 200);
  assert.ok(avgoRevs.data.revisions.length >= 2);
  const latestRev = avgoRevs.data.revisions[0];
  const earliestRev = avgoRevs.data.revisions[avgoRevs.data.revisions.length - 1];
  const diffRes = await callMcpTool(fetchJson, pat, 404, "diff_thesis_versions", {
    ticker: "AVGO",
    fromRevisionId: earliestRev.id,
    toRevisionId: latestRev.id,
  });
  assert.equal(diffRes.isError, false);
  assert.equal(diffRes.payload.diff.meta.fromRevisionId, earliestRev.id);
  assert.equal(diffRes.payload.diff.meta.toRevisionId, latestRev.id);
  assert.ok("targetPrices" in diffRes.payload.diff);
  assert.ok("probabilities" in diffRes.payload.diff);
  assert.ok("hypotheses" in diffRes.payload.diff);
  assert.ok("preMortem" in diffRes.payload.diff);
  assert.ok("variantPerception" in diffRes.payload.diff);

  const crossRevId = nvdaRevs.data.revisions[0]?.id;
  assert.ok(crossRevId);
  const crossRevDiff = await callMcpTool(fetchJson, pat, 405, "diff_thesis_versions", {
    ticker: "AVGO",
    fromRevisionId: earliestRev.id,
    toRevisionId: crossRevId,
  });
  assert.equal(crossRevDiff.isError, true);
  assert.equal(crossRevDiff.payload.code, "REVISION_NOT_FOUND");

  // 3. submit_versioned_proposal (read scope blocked, idempotency, stale snapshot, zero live mutation)
  const dossier = await callMcpTool(fetchJson, pat, 406, "get_thesis_dossier", { ticker: "AVGO" });
  assert.equal(dossier.isError, false);
  const snapHash = dossier.payload.snapshotHash;
  assert.ok(typeof snapHash === "string" && snapHash.length === 64);

  const proposalArgs = {
    ticker: "AVGO",
    baseSnapshotHash: snapHash,
    idempotencyKey: "mcp-v3-contract-key-001",
    proposal: {
      title: "上调定制 ASIC 长期毛利率假设",
      kind: "valuation_update",
      rationale: "根据最新供应链交叉验证，定制芯片项目放量将改善毛利结构。",
      changes: { basePe: 32 },
      citations: ["FY26 Q4 供应链复核"],
    },
  };
  const readBlocked = await callMcpTool(
    fetchJson,
    pat,
    407,
    "submit_versioned_proposal",
    proposalArgs,
  );
  assert.equal(readBlocked.isError, true, "read-only PAT must not call submit_versioned_proposal");

  const [beforeThesis, beforeIc] = await Promise.all([
    fetchJson(`/api/theses/${createdId}`, {}, cookieA),
    fetchJson(`/api/theses/${createdId}/ic`, {}, cookieA),
  ]);
  const submitted = await callMcpTool(
    fetchJson,
    rwPat,
    408,
    "submit_versioned_proposal",
    proposalArgs,
  );
  assert.equal(submitted.isError, false);
  assert.equal(submitted.payload.ok, true);
  assert.equal(submitted.payload.deduplicated, false);
  assert.equal(submitted.payload.status, "pending");
  assert.equal(submitted.payload.mutatedLiveThesis, false);
  assert.equal(submitted.payload.approvedIc, false);

  const [afterThesis, afterIc] = await Promise.all([
    fetchJson(`/api/theses/${createdId}`, {}, cookieA),
    fetchJson(`/api/theses/${createdId}/ic`, {}, cookieA),
  ]);
  assert.equal(afterThesis.data.thesis.updatedAt, beforeThesis.data.thesis.updatedAt);
  assert.equal(afterIc.data.approvals.length, beforeIc.data.approvals.length);

  const deduped = await callMcpTool(
    fetchJson,
    rwPat,
    409,
    "submit_versioned_proposal",
    proposalArgs,
  );
  assert.equal(deduped.isError, false);
  assert.equal(deduped.payload.deduplicated, true);
  assert.equal(deduped.payload.proposalId, submitted.payload.proposalId);

  const alteredReplay = await callMcpTool(fetchJson, rwPat, 411, "submit_versioned_proposal", {
    ...proposalArgs,
    proposal: { ...proposalArgs.proposal, changes: { basePe: 99 } },
  });
  assert.equal(alteredReplay.isError, true);
  assert.equal(alteredReplay.payload.code, "IDEMPOTENCY_CONFLICT");

  // Mutate AVGO so snapshot hash changes -> old baseSnapshotHash must fail with STALE_SNAPSHOT
  const mutated = await fetchJson(
    `/api/theses/${createdId}`,
    {
      method: "PATCH",
      body: JSON.stringify({
        step: "valuation",
        valuationInput: {
          ...afterThesis.data.thesis.valuationInput,
          base: {
            ...afterThesis.data.thesis.valuationInput.base,
            peMultiple: afterThesis.data.thesis.valuationInput.base.peMultiple + 1,
          },
        },
      }),
    },
    cookieA,
  );
  assert.equal(mutated.status, 200);
  const stale = await callMcpTool(fetchJson, rwPat, 410, "submit_versioned_proposal", {
    ...proposalArgs,
    idempotencyKey: "mcp-v3-contract-key-002",
  });
  assert.equal(stale.isError, true);
  assert.equal(stale.payload.code, "STALE_SNAPSHOT");
  assert.ok(stale.payload.currentSnapshotHash && stale.payload.currentSnapshotHash !== snapHash);

  await fetchJson(
    `/api/auth/tokens?id=${encodeURIComponent(patBRes.data.token.id)}`,
    { method: "DELETE" },
    cookieB,
  );
}

export async function verifyWaveW2DownstreamSignal({
  fetchJson,
  createdId,
  nvdaId,
  cookieA,
  cookieB,
}) {
  const avgoBefore = await fetchJson(`/api/theses/${createdId}`, {}, cookieA);
  const nvdaBefore = await fetchJson(`/api/theses/${nvdaId}`, {}, cookieA);
  assert.equal(avgoBefore.status, 200);
  assert.equal(nvdaBefore.status, 200);

  const linkRes = await fetchJson(
    `/api/theses/${createdId}`,
    {
      method: "PATCH",
      body: JSON.stringify({
        step: "cross_checks",
        crossChecks: [
          ...avgoBefore.data.thesis.crossChecks,
          {
            id: `${createdId}-cc-upstream-nvda`,
            peerCompany: "英伟达",
            peerRole: "upstream",
            topic: "数据中心高速互联",
            sourceAnchor: "季报纪要",
            statement: "机架级 AI 集群拉动交换芯片需求",
            alignment: "aligned",
            takeaway: "上游景气度传导至网络芯片",
            linkedThesisId: nvdaId,
          },
        ],
      }),
    },
    cookieA,
  );
  assert.equal(linkRes.status, 200);

  const upstreamEdit = await fetchJson(
    `/api/theses/${nvdaId}`,
    {
      method: "PATCH",
      body: JSON.stringify({
        step: "valuation",
        valuationInput: {
          ...nvdaBefore.data.thesis.valuationInput,
          base: {
            ...nvdaBefore.data.thesis.valuationInput.base,
            peMultiple: nvdaBefore.data.thesis.valuationInput.base.peMultiple + 0.5,
          },
        },
      }),
    },
    cookieA,
  );
  assert.equal(upstreamEdit.status, 200);

  const [inboxA, inboxB, avgoAfter] = await Promise.all([
    fetchJson("/api/inbox", {}, cookieA),
    fetchJson("/api/inbox", {}, cookieB),
    fetchJson(`/api/theses/${createdId}`, {}, cookieA),
  ]);
  assert.equal(inboxA.status, 200);
  const signal = inboxA.data.items.find(
    (item) =>
      item.kind === "upstream_thesis_signal" &&
      item.thesisId === createdId &&
      item.title.includes("上游关联标的输入可能变化"),
  );
  assert.ok(signal, "Expected upstream_thesis_signal inbox alert for linked downstream thesis");
  assert.equal(
    avgoAfter.data.thesis.valuation.base.targetPrice,
    avgoBefore.data.thesis.valuation.base.targetPrice,
    "Downstream thesis valuation must never be auto-modified by upstream updates",
  );
  assert.equal(
    inboxB.data.items.some((item) => item.kind === "upstream_thesis_signal"),
    false,
    "Tenant B must not receive Tenant A upstream cross-thesis alerts",
  );
}

export async function verifyWaveW2PortfolioRoutes({ fetchJson, cookieA, cookieB }) {
  // 1. Risk split fields present
  const riskRes = await fetchJson("/api/portfolio/risk", {}, cookieA);
  assert.equal(riskRes.status, 200);
  assert.ok(riskRes.data.localSecurityRisk && riskRes.data.baseCurrencyRisk);
  assert.ok("navCoveragePct" in riskRes.data);

  // 2. IBKR Flex Import: 401, CSRF 403, preview, unbalanced 409, commit, dedupe, cross-tenant 404, reverse_batch
  const ibkrUnauth = await fetchJson("/api/portfolio/import-ibkr", {
    method: "POST",
    body: JSON.stringify({ op: "preview", accountId: "x", payload: IBKR_SAMPLE_XML }),
  });
  assert.equal(ibkrUnauth.status, 401);

  const ibkrCsrf = await fetchJson(
    "/api/portfolio/import-ibkr",
    {
      method: "POST",
      headers: { Origin: "https://evil.example" },
      body: JSON.stringify({ op: "preview", accountId: "x", payload: IBKR_SAMPLE_XML }),
    },
    cookieA,
  );
  assert.equal(ibkrCsrf.status, 403);

  const acctRes = await fetchJson(
    "/api/portfolio/ledger",
    {
      method: "POST",
      body: JSON.stringify({ op: "create_account", name: "IBKR 契约账本", initialCash: 0 }),
    },
    cookieA,
  );
  assert.equal(acctRes.status, 201);
  const accountId = acctRes.data.account.id;

  const previewRes = await fetchJson(
    "/api/portfolio/import-ibkr",
    {
      method: "POST",
      body: JSON.stringify({ op: "preview", accountId, payload: IBKR_SAMPLE_XML }),
    },
    cookieA,
  );
  assert.equal(previewRes.status, 200);
  assert.equal(previewRes.data.reconciliation.reconciled, true);
  assert.equal(previewRes.data.reconciliation.newTrades.length, 2);

  const ledgerAfterPreview = await fetchJson("/api/portfolio/ledger", {}, cookieA);
  const acctAfterPreview = ledgerAfterPreview.data.accounts.find((a) => a.id === accountId);
  assert.equal(acctAfterPreview.transactions.length, 0, "IBKR preview must not mutate DB");

  const unbalancedCommit = await fetchJson(
    "/api/portfolio/import-ibkr",
    {
      method: "POST",
      body: JSON.stringify({
        op: "commit",
        accountId,
        payload: IBKR_SAMPLE_XML,
        noLeverageConfirmed: true,
        requireReconciled: true,
        expectedEndingCash: 100,
      }),
    },
    cookieA,
  );
  assert.equal(unbalancedCommit.status, 409);

  const commitRes = await fetchJson(
    "/api/portfolio/import-ibkr",
    {
      method: "POST",
      body: JSON.stringify({
        op: "commit",
        accountId,
        payload: IBKR_SAMPLE_XML,
        noLeverageConfirmed: true,
        requireReconciled: true,
      }),
    },
    cookieA,
  );
  assert.equal(commitRes.status, 201);
  assert.equal(commitRes.data.inserted, 2);
  assert.equal(commitRes.data.cashBalance, 3998);
  assert.equal(commitRes.data.reconciliation.reconciled, true);
  const batchId = commitRes.data.importBatchId;
  assert.ok(batchId.startsWith("ibkr_batch_"));

  const dedupeCommit = await fetchJson(
    "/api/portfolio/import-ibkr",
    {
      method: "POST",
      body: JSON.stringify({
        op: "commit",
        accountId,
        payload: IBKR_SAMPLE_XML,
        noLeverageConfirmed: true,
        requireReconciled: false,
      }),
    },
    cookieA,
  );
  assert.equal(dedupeCommit.status, 201);
  assert.equal(dedupeCommit.data.inserted, 0);
  assert.equal(dedupeCommit.data.reconciliation.duplicateRefs.length, 2);

  const crossTenantReverse = await fetchJson(
    "/api/portfolio/import-ibkr",
    {
      method: "POST",
      body: JSON.stringify({ op: "reverse_batch", accountId, importBatchId: batchId }),
    },
    cookieB,
  );
  assert.equal(crossTenantReverse.status, 404);

  // 3. Rebalance Preview (401, CSRF 403, zero DB writes, honest riskDelta omission)
  const rebUnauth = await fetchJson("/api/portfolio/rebalance", {
    method: "POST",
    body: JSON.stringify({ trades: [{ ticker: "NVDA", side: "trim", deltaWeightPct: 5 }] }),
  });
  assert.equal(rebUnauth.status, 401);

  const rebCsrf = await fetchJson(
    "/api/portfolio/rebalance",
    {
      method: "POST",
      headers: { Origin: "https://evil.example" },
      body: JSON.stringify({ trades: [{ ticker: "NVDA", side: "trim", deltaWeightPct: 5 }] }),
    },
    cookieA,
  );
  assert.equal(rebCsrf.status, 403);

  const ledgerBeforeReb = await fetchJson("/api/portfolio/ledger", {}, cookieA);
  const rebRes = await fetchJson(
    "/api/portfolio/rebalance",
    {
      method: "POST",
      body: JSON.stringify({
        accountId,
        trades: [
          { ticker: "NVDA", side: "trim", deltaWeightPct: 5 },
          { ticker: "MU", side: "add", deltaWeightPct: 5 },
        ],
      }),
    },
    cookieA,
  );
  assert.equal(rebRes.status, 200);
  assert.equal(rebRes.data.persisted, false);
  assert.equal(rebRes.data.basis, "ledger");
  assert.ok(rebRes.data.cashBuffer && rebRes.data.singleName && rebRes.data.fxExposure);
  if (rebRes.data.riskDelta.navCoveragePct < 60) {
    assert.equal(rebRes.data.riskDelta.status, "omitted");
  }
  const ledgerAfterReb = await fetchJson("/api/portfolio/ledger", {}, cookieA);
  assert.deepEqual(
    ledgerAfterReb.data.accounts.find((a) => a.id === accountId)?.transactions,
    ledgerBeforeReb.data.accounts.find((a) => a.id === accountId)?.transactions,
    "Rebalance preview must perform zero writes to portfolio ledger",
  );

  // 4. Reverse IBKR batch + double-reversal 409
  const revRes = await fetchJson(
    "/api/portfolio/import-ibkr",
    {
      method: "POST",
      body: JSON.stringify({ op: "reverse_batch", accountId, importBatchId: batchId }),
    },
    cookieA,
  );
  assert.equal(revRes.status, 200);
  assert.equal(revRes.data.reversed, 2);
  assert.equal(revRes.data.cashBalance, 0);

  const revAgain = await fetchJson(
    "/api/portfolio/import-ibkr",
    {
      method: "POST",
      body: JSON.stringify({ op: "reverse_batch", accountId, importBatchId: batchId }),
    },
    cookieA,
  );
  assert.equal(revAgain.status, 409);
}

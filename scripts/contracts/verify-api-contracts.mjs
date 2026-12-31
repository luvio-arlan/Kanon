import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { verifyAccountPlan } from "./account-plan.mjs";
import { verifyDisciplineContracts } from "./discipline.mjs";
import {
  verifyFeedbackContracts,
  verifyFeedbackExport,
  verifyUsageContracts,
} from "./feedback.mjs";
import { verifyHardenedEndpoints } from "./hardened.mjs";
import { verifyIntakeContracts } from "./intake.mjs";
import { seedLabFixture, verifyLabContracts } from "./lab.mjs";
import { PRIVATE_FISCAL_YEAR, verifyPrivateManualFacts } from "./manual-financials.mjs";
import { verifyMcpConnections } from "./mcp-connections.mjs";
import { verifyDownstreamSignal, verifyMcpV3, verifyPortfolioRoutes } from "./mcp-portfolio.mjs";
import { verifyUnsetScenarioContracts } from "./unset-scenarios.mjs";

const ROOT = process.cwd();
const API_DIR = path.join(ROOT, "apps/web/src/app/api");
const PORT = 3141;
const BASE = `http://127.0.0.1:${PORT}`;

const KNOWN_ROUTES = [
  "account/plan/route.ts",
  "ai/agent/apply/route.ts",
  "ai/agent/ask/route.ts",
  "ai/agent/route.ts",
  "ai/copilot/route.ts",
  "auth/ai-credentials/route.ts",
  "auth/login/route.ts",
  "auth/logout/route.ts",
  "auth/me/route.ts",
  "auth/password/route.ts",
  "auth/profile/route.ts",
  "auth/register/route.ts",
  "auth/sessions/route.ts",
  "auth/tokens/route.ts",
  "auth/totp/route.ts",
  "calendar/[token]/route.ts",
  "export/portfolio/route.ts",
  "export/thesis/[id]/route.ts",
  "feedback/route.ts",
  "health/route.ts",
  "import/thesis/route.ts",
  "inbox/decisions/route.ts",
  "inbox/route.ts",
  "internal/jobs/tick/route.ts",
  "lab/backtests/[id]/route.ts",
  "lab/backtests/route.ts",
  "market/benchmarks/route.ts",
  "market/bootstrap/route.ts",
  "market/provider-test/route.ts",
  "market/quotes/route.ts",
  "market/refresh-prices/route.ts",
  "mcp/connections/route.ts",
  "mcp/context/route.ts",
  "mcp/oauth/callback/route.ts",
  "mcp/route.ts",
  "orgs/route.ts",
  "portfolio/attribution/route.ts",
  "portfolio/calibration/route.ts",
  "portfolio/import-ibkr/route.ts",
  "portfolio/ledger/route.ts",
  "portfolio/performance/route.ts",
  "portfolio/rebalance/route.ts",
  "portfolio/risk/route.ts",
  "sec/[ticker]/filing/route.ts",
  "sec/[ticker]/redline/route.ts",
  "sec/[ticker]/route.ts",
  "sec/[ticker]/segments/route.ts",
  "telemetry/client-errors/route.ts",
  "telemetry/usage/route.ts",
  "theses/[id]/discipline/route.ts",
  "theses/[id]/earnings-delta/route.ts",
  "theses/[id]/forecasts/route.ts",
  "theses/[id]/guidance/route.ts",
  "theses/[id]/ic/route.ts",
  "theses/[id]/intake/route.ts",
  "theses/[id]/model-versions/route.ts",
  "theses/[id]/notes/route.ts",
  "theses/[id]/peers/route.ts",
  "theses/[id]/reviews/route.ts",
  "theses/[id]/revisions/route.ts",
  "theses/[id]/route.ts",
  "theses/route.ts",
];

function discoverApiRoutes(dir, prefix = "") {
  const results = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name.startsWith("_")) continue;
    const rel = prefix ? `${prefix}/${entry.name}` : entry.name;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) results.push(...discoverApiRoutes(full, rel));
    else if (entry.name === "route.ts") results.push(rel);
  }
  return results.sort();
}

async function waitForServer(timeoutMs = 15000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(`${BASE}/api/health`);
      if (res.ok) return;
    } catch {}
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error(`Next.js server did not become healthy on ${BASE} within ${timeoutMs}ms`);
}

function extractCookieHeader(res) {
  const raw = res.headers.getSetCookie?.() ?? [];
  return raw
    .map((line) => line.split(";")[0])
    .filter((pair) => pair && !pair.endsWith("="))
    .join("; ");
}

async function fetchJson(urlPath, init, cookieHeader = "") {
  const headers = {
    "Content-Type": "application/json",
    ...(cookieHeader ? { Cookie: cookieHeader } : {}),
    ...(init?.headers ?? {}),
  };
  const res = await fetch(`${BASE}${urlPath}`, { ...init, headers });
  const reqId = res.headers.get("x-request-id") ?? "";
  assert.match(
    reqId,
    /^[A-Za-z0-9_-]{8,64}$/,
    `Missing/invalid X-Request-Id header on ${init?.method ?? "GET"} ${urlPath}: "${reqId}"`,
  );
  const text = await res.text();
  let data;
  try {
    data = JSON.parse(text);
  } catch (err) {
    throw new Error(
      `Invalid JSON from ${init?.method ?? "GET"} ${urlPath} (HTTP ${res.status}): ${text.slice(0, 300)}`,
      { cause: err },
    );
  }
  return { status: res.status, data, cookie: extractCookieHeader(res), requestId: reqId };
}

function mintInvite(dataDir, uses) {
  const out = execFileSync(
    "pnpm",
    [
      "--silent",
      "--filter",
      "@kanon/core",
      "invite:create",
      "--uses",
      String(uses),
      "--days",
      "1",
      "--json",
    ],
    {
      cwd: ROOT,
      env: { ...process.env, DATABASE_URL_MIGRATE: "", KANON_DATA_DIR: dataDir },
      encoding: "utf8",
    },
  );
  const line = out.split("\n").find((l) => l.startsWith("{"));
  assert.ok(line, `invite:create printed no JSON: ${out}`);
  const invite = JSON.parse(line);
  assert.match(invite.link, /\/register\?invite=/);
  return invite.code;
}

function registerBody(phone, inviteCode, extra = {}) {
  return JSON.stringify({
    phone,
    password: "Kanon2026!",
    confirmPassword: "Kanon2026!",
    ...(inviteCode ? { inviteCode } : {}),
    ...extra,
  });
}

async function verifyInviteGate(raceCode) {
  const noCode = await fetchJson("/api/auth/register", {
    method: "POST",
    body: registerBody("137 0013 7001"),
  });
  assert.equal(noCode.status, 403);
  assert.equal(noCode.data.code, "INVITE_REQUIRED");

  const badCode = await fetchJson("/api/auth/register", {
    method: "POST",
    body: registerBody("137 0013 7001", "AAAA-BBBB-CCCC-DDDD"),
  });
  assert.equal(badCode.status, 403);
  assert.equal(badCode.data.code, "INVITE_INVALID");

  const race = await Promise.all(
    ["137 0013 7002", "137 0013 7003"].map((phone) =>
      fetchJson("/api/auth/register", { method: "POST", body: registerBody(phone, raceCode) }),
    ),
  );
  assert.deepEqual(
    race.map((r) => r.status).sort(),
    [201, 403],
    "WP1: a single-use invite must admit exactly one of two concurrent registrations",
  );
  assert.equal(race.find((r) => r.status === 403)?.data.code, "INVITE_INVALID");
}

async function verifyAuthAndIsolation({ teamCode, raceCode }) {
  await verifyInviteGate(raceCode);
  const unauthTheses = await fetchJson("/api/theses");
  assert.equal(unauthTheses.status, 401);
  assert.ok(
    typeof unauthTheses.data.requestId === "string" &&
      unauthTheses.data.requestId.startsWith("req_"),
  );

  const badPhone = await fetchJson("/api/auth/register", {
    method: "POST",
    body: JSON.stringify({
      phone: "12345",
      password: "Kanon2026!",
      confirmPassword: "Kanon2026!",
    }),
  });
  assert.equal(badPhone.status, 400);

  const regA = await fetchJson("/api/auth/register", {
    method: "POST",
    body: registerBody("138 0013 8001", teamCode, {
      displayName: "契约测试员A",
      seedStarterWorkspace: true,
    }),
  });
  assert.equal(regA.status, 201);
  assert.equal(regA.data.user.phoneE164, "+8613800138001");
  assert.ok(regA.cookie.includes("kanon_session="));

  const dupA = await fetchJson("/api/auth/register", {
    method: "POST",
    body: registerBody("+86 138 0013 8001", teamCode),
  });
  assert.equal(dupA.status, 409, "duplicate phone must roll back the spent invite use");

  const wrongPwd = await fetchJson("/api/auth/login", {
    method: "POST",
    body: JSON.stringify({ phone: "13800138001", password: "WrongPassword1" }),
  });
  assert.equal(wrongPwd.status, 401);

  const loginA = await fetchJson("/api/auth/login", {
    method: "POST",
    body: JSON.stringify({ phone: "138 0013 8001", password: "Kanon2026!" }),
  });
  assert.equal(loginA.status, 200);
  const cookieA = loginA.cookie;

  const meA = await fetchJson("/api/auth/me", {}, cookieA);
  assert.equal(meA.status, 200);
  assert.equal(meA.data.user.id, regA.data.user.id);

  const regB = await fetchJson("/api/auth/register", {
    method: "POST",
    body: registerBody("139 0013 9002", teamCode, {
      displayName: "契约测试员B",
      seedStarterWorkspace: false,
    }),
  });
  assert.equal(regB.status, 201);
  return { cookieA, cookieB: regB.cookie };
}

async function verifyCoreCrudAndDiscipline(cookieA, cookieB) {
  const health = await fetchJson("/api/health");
  assert.equal(health.status, 200);
  assert.equal(health.data.status, "healthy");
  assert.equal(typeof health.data.secretsConfigured?.credentials, "boolean");
  assert.equal(typeof health.data.secretsConfigured?.cron, "boolean");
  assert.equal(typeof health.data.secretsConfigured?.secUserAgent, "boolean");
  assert.equal(
    health.data.db?.bypassRls,
    false,
    "G28: local enforced RLS must have bypassRls=false",
  );
  assert.equal(
    health.data.db?.rlsFailClosed,
    true,
    "G28: local enforced RLS must have rlsFailClosed=true",
  );
  assert.ok(
    ["ok", "pending_first_run", "never_ran", "stale", "overrun"].includes(health.data.cron?.state),
    `G20: unexpected health.cron.state=${health.data.cron?.state}`,
  );

  const list = await fetchJson("/api/theses", {}, cookieA);
  assert.equal(list.status, 200);
  assert.ok(Array.isArray(list.data.theses) && list.data.theses.length >= 2);
  const nvdaId = list.data.theses.find((t) => t.ticker === "NVDA")?.id;
  assert.ok(nvdaId);

  const created = await fetchJson(
    "/api/theses",
    {
      method: "POST",
      body: JSON.stringify({
        ticker: "AVGO",
        companyName: "博通",
        sectorTag: "定制芯片 · 网络",
        currentPrice: 180,
      }),
    },
    cookieA,
  );
  assert.equal(created.status, 201);
  const id = created.data.thesis.id;

  const isolatedRead = await fetchJson(`/api/theses/${id}`, {}, cookieB);
  assert.equal(isolatedRead.status, 404);

  const patchedPort = await fetchJson(
    `/api/theses/${id}`,
    {
      method: "PATCH",
      body: JSON.stringify({
        step: "portfolio",
        portfolioRole: "starter",
        currentWeightPct: 5,
        targetMaxWeightPct: 12,
        avgCostBasis: 175,
      }),
    },
    cookieA,
  );
  assert.equal(patchedPort.status, 200);
  assert.equal(patchedPort.data.thesis.currentWeightPct, 5);

  const occConflict = await fetchJson(
    `/api/theses/${id}`,
    {
      method: "PATCH",
      body: JSON.stringify({
        step: "price_anchor",
        currentPrice: 181,
        expectedUpdatedAt: "2020-01-01T00:00:00.000Z",
      }),
    },
    cookieA,
  );
  assert.equal(occConflict.status, 409);

  const patchedDrivers = await fetchJson(
    `/api/theses/${id}`,
    {
      method: "PATCH",
      body: JSON.stringify({
        step: "valuation",
        valuationInput: patchedPort.data.thesis.valuationInput,
        modelMode: "ev_fcf",
        driverInputs: { baseOwnerFcfB: 26, ownerFcfMultipleBase: 22, cashB: 9, totalDebtB: 60 },
      }),
    },
    cookieA,
  );
  assert.equal(patchedDrivers.status, 200);
  assert.equal(patchedDrivers.data.thesis.valuationModelMode, "ev_fcf");
  assert.equal(patchedDrivers.data.thesis.valuationDriverInputs?.baseOwnerFcfB, 26);

  const thesisCsrfBlocked = await fetchJson(
    `/api/theses/${id}`,
    {
      method: "PATCH",
      headers: { Origin: "https://evil.example" },
      body: JSON.stringify({ step: "price_anchor", currentPrice: 182 }),
    },
    cookieA,
  );
  assert.equal(thesisCsrfBlocked.status, 403);

  const blocked = await fetchJson(
    `/api/theses/${id}/discipline`,
    {
      method: "POST",
      body: JSON.stringify({
        action: "buy",
        noLeverageConfirmed: false,
        positionCapConfirmed: true,
        exitRule: "测试零杠杆拦截",
        emotion: "fomo",
        priceAnchor: 180,
        note: "",
      }),
    },
    cookieA,
  );
  assert.equal(blocked.status, 400);

  const passed = await fetchJson(
    `/api/theses/${id}/discipline`,
    {
      method: "POST",
      body: JSON.stringify({
        action: "buy",
        noLeverageConfirmed: true,
        positionCapConfirmed: true,
        exitRule: "定制芯片毛利率跌破阈值无条件减仓",
        emotion: "calm",
        priceAnchor: 180,
        note: "零杠杆执行",
      }),
    },
    cookieA,
  );
  assert.equal(passed.status, 201);

  const h0 = passed.data.thesis.hypotheses[0];
  const qrev = await fetchJson(
    `/api/theses/${id}/reviews`,
    {
      method: "POST",
      body: JSON.stringify({
        quarterLabel: "FY26 Q4",
        summary: "AI ASIC 订单强劲且自由现金流稳健",
        hypothesisVerdicts: [
          { hypothesisId: h0.id, title: h0.title, verdict: "strengthened", evidence: "订单超预期" },
        ],
        applyStatusUpdates: true,
      }),
    },
    cookieA,
  );
  assert.equal(qrev.status, 201);

  const revs = await fetchJson(`/api/theses/${id}/revisions`, {}, cookieA);
  assert.equal(revs.status, 200);
  assert.ok(revs.data.revisions.length >= 4);
  return { createdId: id, nvdaId };
}

async function verifyMcpReview(thesisId, cookie, pat) {
  const thesis = async () => (await fetchJson(`/api/theses/${thesisId}`, {}, cookie)).data.thesis;
  const [hyp] = (await thesis()).hypotheses;
  const verdict = hyp.status === "warning" ? "strengthened" : "weakened";
  for (const apply of [false, true]) {
    const args = {
      ticker: "NVDA",
      quarterLabel: "FY26 Q1",
      summary: "Quarterly evidence review",
      hypothesisVerdicts: [
        {
          hypothesisId: hyp.id,
          title: hyp.title,
          verdict,
          evidence: "Updated quarterly filing evidence",
        },
      ],
      ...(apply ? { applyStatusUpdates: true } : {}),
    };
    const response = await fetchJson("/api/mcp", {
      method: "POST",
      headers: { Authorization: `Bearer ${pat}` },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: 304,
        method: "tools/call",
        params: { name: "draft_quarterly_review", arguments: args },
      }),
    });
    assert.equal(response.data.result.isError, false);
    const { reviewId } = JSON.parse(response.data.result.content[0].text);
    const reviews = await fetchJson(`/api/theses/${thesisId}/reviews`, {}, cookie);
    assert.ok(reviews.data.reviews.some((r) => r.id === reviewId));
    assert.equal(
      (await thesis()).hypotheses.find((h) => h.id === hyp.id).status,
      apply ? (verdict === "strengthened" ? "validated" : "warning") : hyp.status,
    );
  }
}

async function verifyAiExportImportAndMcp(createdId, nvdaId, cookieA, cookieB) {
  await verifyPrivateManualFacts({ fetchJson, nvdaId, cookieA, cookieB });
  const copilot = await fetchJson(
    "/api/ai/copilot",
    { method: "POST", body: JSON.stringify({ action: "red_team", thesisId: nvdaId }) },
    cookieA,
  );
  assert.equal(copilot.status, 200);
  assert.equal(copilot.data.action, "red_team");

  const agentRes = await fetch(`${BASE}/api/ai/agent`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: cookieA },
    body: JSON.stringify({ thesisId: nvdaId }),
  });
  assert.equal(agentRes.status, 200);
  const sseText = await agentRes.text();
  assert.ok(sseText.includes(": connected"), "SSE stream should emit instant : connected frame");
  const readyLine = sseText
    .split(/\r?\n\r?\n/)
    .map((frame) =>
      frame
        .split(/\r?\n/)
        .filter((line) => line.startsWith("data:"))
        .map((line) => line.slice(5).trim())
        .join("\n"),
    )
    .filter(Boolean)
    .map((raw) => JSON.parse(raw))
    .find((evt) => evt.type === "briefing_ready");
  assert.ok(readyLine?.runId && readyLine.briefing.traces.length >= 6);
  assert.equal(readyLine.briefing.priceEvidence.currentPrice, readyLine.briefing.priceBasis);
  assert.ok(readyLine.briefing.priceEvidence.source);
  assert.ok(typeof readyLine.briefing.bearRebuttal === "string");

  assert.ok(
    readyLine.briefing.traces.some((trace) =>
      trace.citation?.includes(`手工录入 · NVDA · ${PRIVATE_FISCAL_YEAR}`),
    ),
  );
  const propIds = readyLine.briefing.proposals.slice(0, 2).map((p) => p.id);
  const applied = await fetchJson(
    "/api/ai/agent/apply",
    { method: "POST", body: JSON.stringify({ runId: readyLine.runId, proposalIds: propIds }) },
    cookieA,
  );
  assert.equal(applied.status, 200);
  for (const pid of propIds) {
    assert.ok(applied.data.appliedProposalIds.includes(pid));
  }
  assert.ok(applied.data.thesis?.id === nvdaId);

  const runsHistory = await fetchJson(`/api/ai/agent?thesisId=${nvdaId}`, {}, cookieA);
  assert.equal(runsHistory.status, 200);
  assert.ok(runsHistory.data.runs.length >= 1);

  const askIc = await fetchJson(
    "/api/ai/agent/ask",
    {
      method: "POST",
      body: JSON.stringify({ thesisId: nvdaId, question: "当前隐含增速与安全买点是多少？" }),
    },
    cookieA,
  );
  assert.equal(askIc.status, 200);
  assert.ok(askIc.data.answer.length > 10);
  assert.ok(askIc.data.priceEvidence.currentPrice > 0);
  assert.equal(askIc.data.priceEvidence.currency, readyLine.briefing.priceEvidence.currency);
  assert.equal(
    askIc.data.priceEvidence.referencePrice,
    readyLine.briefing.priceEvidence.referencePrice,
  );
  assert.ok(askIc.data.citations.includes(`手工录入 ${PRIVATE_FISCAL_YEAR} 财务法证`));

  const askFollowUp = await fetchJson(
    "/api/ai/agent/ask",
    {
      method: "POST",
      body: JSON.stringify({
        thesisId: nvdaId,
        question: "那下降 5 个百分点呢？",
        history: [
          { question: "如果毛利率下降 3 个百分点，估值会怎么变？", answer: "敏感度测算。" },
        ],
      }),
    },
    cookieA,
  );
  assert.equal(askFollowUp.status, 200);
  assert.ok(askFollowUp.data.citations.some((c) => c.includes("估值情景测算")));
  const askTooMuchHistory = await fetchJson(
    "/api/ai/agent/ask",
    {
      method: "POST",
      body: JSON.stringify({
        thesisId: nvdaId,
        question: "那下降 5 个百分点呢？",
        history: Array.from({ length: 4 }, () => ({ question: "毛利率？", answer: "—" })),
      }),
    },
    cookieA,
  );
  assert.equal(askTooMuchHistory.status, 400);

  const delUnauth = await fetchJson(`/api/ai/agent?runId=${readyLine.runId}`, { method: "DELETE" });
  assert.equal(delUnauth.status, 401);
  const delBad = await fetchJson("/api/ai/agent", { method: "DELETE" }, cookieA);
  assert.equal(delBad.status, 400);
  const delCrossTenant = await fetchJson(
    `/api/ai/agent?runId=${readyLine.runId}`,
    { method: "DELETE" },
    cookieB,
  );
  assert.ok(delCrossTenant.status === 403 || delCrossTenant.status === 404);
  const delOwn = await fetchJson(
    `/api/ai/agent?runId=${readyLine.runId}`,
    { method: "DELETE" },
    cookieA,
  );
  assert.equal(delOwn.status, 200);
  assert.equal(delOwn.data.ok, true);
  const runsAfterDelete = await fetchJson(`/api/ai/agent?thesisId=${nvdaId}`, {}, cookieA);
  assert.equal(runsAfterDelete.status, 200);
  assert.ok(!runsAfterDelete.data.runs.some((r) => r.id === readyLine.runId));

  const csv = await fetch(`${BASE}/api/export/portfolio`, { headers: { Cookie: cookieA } });
  assert.equal(csv.status, 200);
  const archive = await fetchJson(`/api/export/thesis/${createdId}?format=json`, {}, cookieA);
  assert.equal(archive.status, 200);
  assert.equal(archive.data.thesis.ticker, "AVGO");

  const imported = await fetchJson(
    "/api/import/thesis",
    {
      method: "POST",
      body: JSON.stringify({
        archive: { ...archive.data, thesis: { ...archive.data.thesis, ticker: "AVGO2" } },
        mode: "create_copy",
      }),
    },
    cookieA,
  );
  assert.equal(imported.status, 201);
  assert.equal(imported.data.thesis.ticker, "AVGO2");

  const mcpAll = await fetchJson("/api/mcp/context", {}, cookieA);
  assert.equal(mcpAll.status, 200);
  assert.equal(mcpAll.data.scope, "portfolio");
  const mcpNvda = await fetchJson("/api/mcp/context?ticker=NVDA", {}, cookieA);
  assert.equal(mcpNvda.status, 200);
  assert.equal(mcpNvda.data.thesis.ticker, "NVDA");

  const csrfRejected = await fetchJson(
    "/api/auth/profile",
    {
      method: "PATCH",
      headers: { Origin: "https://evil.example" },
      body: JSON.stringify({ displayName: "Blocked" }),
    },
    cookieA,
  );
  assert.equal(csrfRejected.status, 403);

  const profilePatch = await fetchJson(
    "/api/auth/profile",
    { method: "PATCH", body: JSON.stringify({ displayName: "买方契约测试员" }) },
    cookieA,
  );
  assert.equal(profilePatch.status, 200);
  assert.equal(profilePatch.data.user.displayName, "买方契约测试员");

  const sessList = await fetchJson("/api/auth/sessions", {}, cookieA);
  assert.equal(sessList.status, 200);
  assert.ok(sessList.data.sessions.length >= 1);
  const sessRevoke = await fetchJson("/api/auth/sessions", { method: "DELETE" }, cookieA);
  assert.equal(sessRevoke.status, 200);

  const pwdChange = await fetchJson(
    "/api/auth/password",
    {
      method: "POST",
      body: JSON.stringify({
        currentPassword: "Kanon2026!",
        newPassword: "Kanon2027#",
        confirmPassword: "Kanon2027#",
      }),
    },
    cookieA,
  );
  assert.equal(pwdChange.status, 200);
  assert.ok(pwdChange.cookie.includes("kanon_session="));
  const staleRes = await fetchJson("/api/auth/sessions", {}, cookieA);
  assert.equal(staleRes.status, 401);
  cookieA = pwdChange.cookie;

  const totpStatus = await fetchJson("/api/auth/totp", {}, cookieA);
  assert.equal(totpStatus.status, 200);
  assert.equal(totpStatus.data.enabled, false);
  const totpBegin = await fetchJson(
    "/api/auth/totp",
    { method: "POST", body: JSON.stringify({ action: "begin" }) },
    cookieA,
  );
  assert.equal(totpBegin.status, 200);
  assert.ok(totpBegin.data.otpauthUri.startsWith("otpauth://totp/KANON:"));

  const createdPat = await fetchJson(
    "/api/auth/tokens",
    { method: "POST", body: JSON.stringify({ name: "CI MCP", expiresInDays: 30 }) },
    cookieA,
  );
  assert.equal(createdPat.status, 201);
  const pat = createdPat.data.plaintextToken;
  assert.ok(pat.startsWith("kanon_pat_"));

  const patList = await fetchJson("/api/auth/tokens", {}, cookieA);
  assert.equal(patList.status, 200);
  assert.equal(patList.data.tokens.length, 1);

  const mcpInit = await fetchJson("/api/mcp", {
    method: "POST",
    headers: { Authorization: `Bearer ${pat}` },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "initialize" }),
  });
  assert.equal(mcpInit.status, 200);
  assert.equal(mcpInit.data.result.serverInfo.name, "kanon-research-os");

  const mcpNotif = await fetch(`${BASE}/api/mcp`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${pat}` },
    body: JSON.stringify({ jsonrpc: "2.0", method: "notifications/initialized" }),
  });
  assert.equal(mcpNotif.status, 202);

  const mcpTools = await fetchJson("/api/mcp", {
    method: "POST",
    headers: { Authorization: `Bearer ${pat}` },
    body: JSON.stringify({ jsonrpc: "2.0", id: 2, method: "tools/list" }),
  });
  assert.equal(mcpTools.status, 200);
  const mcpToolNames = mcpTools.data.result.tools.map((t) => t.name);
  assert.equal(mcpToolNames.filter((n) => !n.startsWith("ic_")).length, 12);
  assert.ok(mcpToolNames.includes("ic_stress_test_reverse_dcf"));
  assert.ok(mcpToolNames.includes("ic_run_valuation_what_if"));
  assert.ok(mcpToolNames.includes("ic_recall_prior_review"));
  assert.ok(mcpToolNames.includes("ic_diagnose_thesis"));

  const mcpResearchCall = await fetchJson("/api/mcp", {
    method: "POST",
    headers: { Authorization: `Bearer ${pat}` },
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: 201,
      method: "tools/call",
      params: { name: "ic_stress_test_reverse_dcf", arguments: { ticker: "NVDA" } },
    }),
  });
  assert.equal(mcpResearchCall.status, 200);
  assert.equal(mcpResearchCall.data.result.isError, false);
  assert.match(mcpResearchCall.data.result.content[0].text, /Reverse-DCF/);

  const mcpResearchBadArgs = await fetchJson("/api/mcp", {
    method: "POST",
    headers: { Authorization: `Bearer ${pat}` },
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: 202,
      method: "tools/call",
      params: { name: "ic_compare_sec_periods", arguments: { ticker: "NVDA" } },
    }),
  });
  assert.equal(mcpResearchBadArgs.status, 200);
  assert.equal(mcpResearchBadArgs.data.result.isError, true);

  const mcpCall = await fetchJson("/api/mcp", {
    method: "POST",
    headers: { Authorization: `Bearer ${pat}` },
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: 3,
      method: "tools/call",
      params: { name: "get_thesis_dossier", arguments: { ticker: "NVDA" } },
    }),
  });
  assert.equal(mcpCall.status, 200);
  assert.equal(mcpCall.data.result.isError, false);

  const mcpCalibCall = await fetchJson("/api/mcp", {
    method: "POST",
    headers: { Authorization: `Bearer ${pat}` },
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: 301,
      method: "tools/call",
      params: { name: "get_portfolio_calibration", arguments: {} },
    }),
  });
  assert.equal(mcpCalibCall.status, 200);
  assert.equal(mcpCalibCall.data.result.isError, false);

  const mcpWriteBlocked = await fetchJson("/api/mcp", {
    method: "POST",
    headers: { Authorization: `Bearer ${pat}` },
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: 302,
      method: "tools/call",
      params: {
        name: "add_catalyst_event",
        arguments: {
          ticker: "NVDA",
          title: "Should Fail",
          dateLabel: "FY27 Q1",
          category: "earnings",
          impact: "medium",
          direction: "bullish",
          verificationMetric: "Margin > 70%",
        },
      },
    }),
  });
  assert.equal(mcpWriteBlocked.status, 200);
  assert.equal(mcpWriteBlocked.data.result.isError, true);

  const rwPatRes = await fetchJson(
    "/api/auth/tokens",
    {
      method: "POST",
      body: JSON.stringify({ name: "CI MCP RW", scope: "read_write", expiresInDays: 30 }),
    },
    cookieA,
  );
  assert.equal(rwPatRes.status, 201);
  const rwPat = rwPatRes.data.plaintextToken;

  const mcpWriteOk = await fetchJson("/api/mcp", {
    method: "POST",
    headers: { Authorization: `Bearer ${rwPat}` },
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: 303,
      method: "tools/call",
      params: {
        name: "add_catalyst_event",
        arguments: {
          ticker: "NVDA",
          title: "Vera Rubin 量产进度",
          dateLabel: "FY27 Q2",
          category: "product",
          impact: "high",
          direction: "bullish",
          verificationMetric: "出货量 > 预期",
        },
      },
    }),
  });
  assert.equal(mcpWriteOk.status, 200);
  assert.equal(mcpWriteOk.data.result.isError, false);

  await verifyMcpReview(nvdaId, cookieA, rwPat);
  await verifyMcpV3({ fetchJson, createdId, nvdaId, cookieA, cookieB, pat, rwPat });
  await verifyDownstreamSignal({ fetchJson, createdId, nvdaId, cookieA, cookieB });
  await verifyPortfolioRoutes({ fetchJson, cookieA, cookieB });
  const rwRevoke = await fetchJson(
    `/api/auth/tokens?id=${encodeURIComponent(rwPatRes.data.token.id)}`,
    { method: "DELETE" },
    cookieA,
  );
  assert.equal(rwRevoke.status, 200);

  const mcpResources = await fetchJson("/api/mcp", {
    method: "POST",
    headers: { Authorization: `Bearer ${pat}` },
    body: JSON.stringify({ jsonrpc: "2.0", id: 4, method: "resources/list" }),
  });
  assert.equal(mcpResources.status, 200);
  assert.ok(mcpResources.data.result.resources.length >= 2);

  const mcpContextPat = await fetchJson("/api/mcp/context", {
    headers: { Authorization: `Bearer ${pat}` },
  });
  assert.equal(mcpContextPat.status, 200);

  const patRevoke = await fetchJson(
    `/api/auth/tokens?id=${encodeURIComponent(createdPat.data.token.id)}`,
    { method: "DELETE" },
    cookieA,
  );
  assert.equal(patRevoke.status, 200);

  const revokedMcp = await fetchJson("/api/mcp", {
    method: "POST",
    headers: { Authorization: `Bearer ${pat}` },
    body: JSON.stringify({ jsonrpc: "2.0", id: 5, method: "ping" }),
  });
  assert.equal(revokedMcp.status, 401);

  const secFiling = await fetchJson("/api/sec/NVDA/filing", {}, cookieA);
  assert.equal(secFiling.status, 200);
  assert.equal(secFiling.data.ticker, "NVDA");

  const marketQuotes = await fetchJson("/api/market/quotes?tickers=NVDA", {}, cookieA);
  assert.equal(marketQuotes.status, 200);

  const benchmarks = await fetchJson("/api/market/benchmarks?ticker=NVDA&price=135", {}, cookieA);
  assert.equal(benchmarks.status, 200);
  assert.ok(Array.isArray(benchmarks.data.peers) && benchmarks.data.peers.length >= 3);

  const noteCreate = await fetchJson(
    `/api/theses/${nvdaId}/notes`,
    {
      method: "POST",
      body: JSON.stringify({
        kind: "earnings_call",
        periodLabel: "FY26 Q2",
        title: "法说会指引复盘",
        content: "管理层指引数据中心毛利率维持 74% 区间，Blackwell 产能持续爬坡。",
        guidanceMetric: "综合毛利率",
        guidancePromised: "74.0%",
        guidanceDelivered: "74.6%",
      }),
    },
    cookieA,
  );
  assert.equal(noteCreate.status, 201);
  const notesList = await fetchJson(`/api/theses/${nvdaId}/notes`, {}, cookieA);
  assert.equal(notesList.status, 200);
  assert.ok(notesList.data.notes.length >= 1);
  const noteDel = await fetchJson(
    `/api/theses/${nvdaId}/notes?noteId=${noteCreate.data.note.id}`,
    { method: "DELETE" },
    cookieA,
  );
  assert.equal(noteDel.status, 200);

  const calibration = await fetchJson("/api/portfolio/calibration", {}, cookieA);
  assert.equal(calibration.status, 200);
  assert.equal(typeof calibration.data.calibration.weightedCalibrationScore, "number");
  assert.equal(typeof calibration.data.digest.summaryLine, "string");

  const providerTest = await fetchJson(
    "/api/market/provider-test",
    { method: "POST", body: JSON.stringify({ provider: "yahoo", ticker: "NVDA" }) },
    cookieA,
  );
  assert.equal(providerTest.status, 200);

  const del1 = await fetchJson(`/api/theses/${createdId}`, { method: "DELETE" }, cookieA);
  const del2 = await fetchJson(
    `/api/theses/${imported.data.thesis.id}`,
    { method: "DELETE" },
    cookieA,
  );
  assert.equal(del1.status, 200);
  assert.equal(del2.status, 200);

  const logout = await fetchJson("/api/auth/logout", { method: "POST" }, cookieA);
  assert.equal(logout.status, 200);
  const afterLogout = await fetchJson("/api/theses", {}, cookieA);
  assert.equal(afterLogout.status, 401);
}

async function stopServer(server) {
  if (server.exitCode !== null || server.signalCode !== null) return;
  const exited = new Promise((resolve) => server.once("exit", resolve));
  try {
    process.kill(-server.pid, "SIGTERM");
  } catch {
    server.kill("SIGTERM");
  }
  await Promise.race([exited, new Promise((r) => setTimeout(r, 10_000))]);
  for (let i = 0; i < 50; i += 1) {
    const up = await fetch(`${BASE}/api/health`).then(
      () => true,
      () => false,
    );
    if (!up) return;
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error("Next.js server did not stop within 10s");
}

async function main() {
  const discovered = discoverApiRoutes(API_DIR);
  assert.deepEqual(
    discovered,
    [...KNOWN_ROUTES].sort(),
    "Discovered API routes drifted from contract inventory — update verify-api-contracts.mjs",
  );

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "kanon-api-verify-"));
  const invites = { teamCode: mintInvite(tmpDir, 2), raceCode: mintInvite(tmpDir, 1) };
  await seedLabFixture(ROOT, tmpDir);
  const server = spawn("pnpm", ["--filter", "@kanon/web", "start"], {
    cwd: ROOT,
    env: {
      ...process.env,
      PORT: String(PORT),
      KANON_DATA_DIR: tmpDir,
      KANON_RLS_ENFORCE_LOCAL: "1",
      KANON_SIGNUP_MODE: "",
      CRON_SECRET: "test-cron-secret",
      OPENAI_API_KEY: "",
      OPENAI_BASE_URL: "https://api.openai.com/v1",
      KANON_OPENAI_MODEL: "",
      ANTHROPIC_API_KEY: "",
      GEMINI_API_KEY: "",
      DEEPSEEK_API_KEY: "",
    },
    stdio: "pipe",
    detached: true,
  });

  try {
    await waitForServer();
    const [homeRes, loginRes, registerRes, welcomeRes, thesisUnauthRes, sampleRes] =
      await Promise.all([
        fetch(`${BASE}/`, { redirect: "manual" }),
        fetch(`${BASE}/login`),
        fetch(`${BASE}/register`),
        fetch(`${BASE}/welcome`, { redirect: "manual" }),
        fetch(`${BASE}/thesis/demo-id?step=4`, { redirect: "manual" }),
        fetch(`${BASE}/sample/nvda`, { redirect: "manual" }),
      ]);
    assert.equal(homeRes.status, 307);
    assert.ok(homeRes.headers.get("location")?.endsWith("/login"));
    assert.equal(thesisUnauthRes.status, 307);
    assert.ok(thesisUnauthRes.headers.get("location")?.includes("/login?next=%2Fthesis%2Fdemo-id"));
    assert.equal(sampleRes.status, 200, "U2-3: /sample/nvda must return 200 without auth");
    const sample = await sampleRes.text();
    assert.ok(sample.includes('id="sample-comparison"'), "Missing sample comparison section");
    assert.ok(
      sample.includes('aria-label="两期财务对比"'),
      "Missing server-rendered comparison table",
    );
    assert.ok(!sample.includes("追问这两期"), "Anonymous samples cannot invoke an account's Agent");
    assert.equal(loginRes.status, 200);
    assert.equal(loginRes.headers.get("x-content-type-options"), "nosniff");
    assert.equal(loginRes.headers.get("x-frame-options"), "DENY");
    assert.ok(loginRes.headers.get("content-security-policy")?.includes("default-src 'self'"));
    assert.equal(registerRes.status, 200);
    assert.ok(
      (await registerRes.text()).includes("仅限邀请"),
      "WP1: /register must render invite-only state",
    );
    assert.equal(welcomeRes.status, 307);
    assert.ok(welcomeRes.headers.get("location")?.endsWith("/login"));

    const { cookieA, cookieB } = await verifyAuthAndIsolation(invites);
    const authedHomeRes = await fetch(`${BASE}/`, { headers: { Cookie: cookieA } });
    assert.equal(authedHomeRes.status, 200);
    const { createdId, nvdaId } = await verifyCoreCrudAndDiscipline(cookieA, cookieB);
    const canvasRes = await fetch(`${BASE}/thesis/${nvdaId}`, { headers: { Cookie: cookieA } });
    assert.equal(canvasRes.status, 200);
    await verifyHardenedEndpoints({ BASE, fetchJson }, createdId, nvdaId, cookieA, cookieB);
    await verifyIntakeContracts({ fetchJson, nvdaId, cookieA, cookieB });
    await verifyFeedbackContracts({ fetchJson, nvdaId, cookieA, cookieB });
    await verifyUsageContracts({ fetchJson, nvdaId, cookieA, cookieB });
    await verifyDisciplineContracts({ fetchJson, nvdaId, cookieA, cookieB });
    await verifyMcpConnections({ BASE, fetchJson }, cookieA);
    await verifyAccountPlan({ BASE, fetchJson }, cookieA);
    await verifyLabContracts({ fetchJson, cookieA, cookieB });
    await verifyUnsetScenarioContracts({ BASE, fetchJson }, cookieA);
    await verifyAiExportImportAndMcp(createdId, nvdaId, cookieA, cookieB);
    await stopServer(server);
    verifyFeedbackExport({ root: ROOT, dataDir: tmpDir });
    process.stdout.write(
      `KANON API & SSR Contract Verification passed (${discovered.length} routes inventoried & verified).\n`,
    );
  } finally {
    await stopServer(server);
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

main().catch((err) => {
  process.stderr.write(
    `KANON API Contract Verification FAILED: ${err instanceof Error ? err.stack : String(err)}\n`,
  );
  process.exit(1);
});

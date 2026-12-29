import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { DEFAULT_WORKSPACE_USER_ID, type ThesisDetail } from "@kanon/core";
import {
  createQuarterlyReview,
  createThesis,
  type KanonDb,
  listThesisRevisions,
  updateThesisStepChecked,
} from "@kanon/core/db";
import { createMemoryKanonDb } from "@kanon/core/testing";
import { executeMcpToolCall, listMcpResources } from "./_mcp-tools";

const UNSET = "尚未设定三情景";
const TICKER = "ASML";
const USER = DEFAULT_WORKSPACE_USER_ID;

interface Case {
  eps: number | null;
  targetPrice?: number | null;
  cagrPct?: number | null;
}
interface Payload {
  theses: Record<string, unknown>[];
  thesis: { valuation: Record<string, unknown> & { base: Case }; valuationInput: { base: Case } };
  liveValuation: Record<string, unknown> & { base: Case };
  expectations: Record<string, unknown>;
  revisionAsOf: Record<string, unknown>;
  quarterlyReviews: { quarterLabel: string; baseTargetAtReview: unknown; scenarioGap: unknown }[];
  diff: { targetPrices: { base: Record<string, unknown> } };
}

let memory: Awaited<ReturnType<typeof createMemoryKanonDb>>;
let db: KanonDb;
let thesis: ThesisDetail;

async function call(name: string, args: Record<string, unknown> = {}): Promise<Payload> {
  const result = await executeMcpToolCall(db, USER, name, args);
  assert.ok(!result.isError, JSON.stringify(result.payload));
  return JSON.parse(JSON.stringify(result.payload));
}

const portfolioRow = async () =>
  (await call("list_portfolio_theses")).theses.find((row) => row.ticker === TICKER);
async function saveReview(quarterLabel: string) {
  const [first] = thesis.hypotheses;
  assert.ok(first);
  const { id: hypothesisId, title } = first;
  const hypothesisVerdicts = [
    { hypothesisId, title, verdict: "unchanged" as const, evidence: "订单不变" },
  ];
  const input = { quarterLabel, summary: "订单能见度延长", hypothesisVerdicts };
  await createQuarterlyReview(db, thesis.id, { ...input, applyStatusUpdates: false }, USER);
}

async function reviewTargets() {
  const { quarterlyReviews } = await call("get_thesis_dossier", { ticker: TICKER });
  return Object.fromEntries(
    quarterlyReviews.map((r) => [r.quarterLabel, [r.baseTargetAtReview, r.scenarioGap]]),
  );
}

const today = () => new Date().toISOString().slice(0, 10);

before(async () => {
  memory = await createMemoryKanonDb();
  db = memory.db;
  thesis = await createThesis(
    db,
    { ticker: TICKER, companyName: "阿斯麦", sectorTag: "光刻机", currentPrice: 134.42 },
    USER,
  );
});
after(() => memory.close());

test("MCP reports unset scenarios as missing with the reason", async () => {
  const row = await portfolioRow();
  assert.equal(row?.baseTargetPrice, null);
  assert.equal(row?.baseCagrPct, null);
  assert.equal(row?.scenarioGap, UNSET);

  const dossier = await call("get_thesis_dossier", { ticker: TICKER });
  for (const valuation of [dossier.thesis.valuation, dossier.liveValuation]) {
    assert.equal(valuation.scenarioGap, UNSET);
    assert.equal(valuation.expectedTargetPrice, null);
    assert.equal(valuation.base.targetPrice, null);
    assert.equal(valuation.base.cagrPct, null);
  }
  assert.equal(dossier.thesis.valuationInput.base.eps, null);
  assert.deepEqual(
    Object.entries(dossier.expectations).filter(([, value]) => typeof value === "number"),
    [],
  );

  await saveReview("FY26 Q1");
  assert.deepEqual(await reviewTargets(), { "FY26 Q1": [null, UNSET] });

  const asOf = await call("read_dossier_as_of", { ticker: TICKER, asOfDate: today() });
  assert.equal(asOf.revisionAsOf.baseTargetPrice, null);
  assert.equal(asOf.revisionAsOf.scenarioGap, UNSET);

  const resources = await listMcpResources(db, USER);
  const resource = resources.find((r) => r.uri.endsWith(TICKER));
  assert.match(resource?.description ?? "", /scenarios not set/);
});

test("MCP returns the researcher's figures once the scenarios are set", async () => {
  await updateThesisStepChecked(
    db,
    thesis.id,
    {
      step: "valuation",
      valuationInput: {
        currentPrice: 134.42,
        horizonYears: 3,
        bear: { eps: 5, peMultiple: 18, probability: 0.25 },
        base: { eps: 8, peMultiple: 25, probability: 0.5 },
        bull: { eps: 10, peMultiple: 28, probability: 0.25 },
      },
    },
    USER,
  );
  const row = await portfolioRow();
  assert.equal(row?.baseTargetPrice, 200);
  assert.equal(typeof row?.baseCagrPct, "number");
  assert.equal(row?.scenarioGap, null);
  const dossier = await call("get_thesis_dossier", { ticker: TICKER });
  assert.equal(dossier.thesis.valuation.base.targetPrice, 200);
  assert.equal(dossier.thesis.valuationInput.base.eps, 8);

  const [latest, first] = await listThesisRevisions(db, thesis.id);
  assert.ok(latest && first);
  const { diff } = await call("diff_thesis_versions", {
    ticker: TICKER,
    fromRevisionId: first.id,
    toRevisionId: latest.id,
  });
  assert.deepEqual(diff.targetPrices.base, { before: null, after: 200, delta: null });

  await saveReview("FY26 Q2");
  assert.deepEqual(await reviewTargets(), { "FY26 Q1": [null, UNSET], "FY26 Q2": [200, null] });
});

import { afterAll, beforeAll, expect, it } from "vitest";
import type { AgentProposal } from "../../../contracts/ai-contracts";
import { DEFAULT_WORKSPACE_USER_ID as userId } from "../../../contracts/auth-contracts";
import { seedIfEmpty } from "../../bootstrap";
import { createMemoryKanonDb, type KanonDb } from "../../client";
import { saveAgentRun } from "../review-and-agent-store";
import { createThesis, updateThesisStep } from "../thesis-mutations";
import { getThesisById } from "../thesis-queries";
import {
  applyAgentProposalsAtomic,
  listAgentRuns,
  StaleFieldProposalError,
} from "./agent-apply-store";

let db: KanonDb;
let close: () => Promise<void>;

beforeAll(async () => {
  const mem = await createMemoryKanonDb();
  db = mem.db;
  close = mem.close;
  await seedIfEmpty(db);
});
afterAll(() => close());

function suggestion(
  id: string,
  target: AgentProposal["target"],
  beforePreview?: string,
): AgentProposal {
  return {
    id,
    target,
    beforePreview,
    title: "核对核心分歧",
    content: "检验经常性收入增速是否仍可延续。",
    rationale: "复核公司披露与当前预期",
    citation: "FY2026 原文",
  };
}
async function setup(ticker: string, proposals: AgentProposal[]) {
  const thesis = await createThesis(db, {
    ticker,
    companyName: "Review",
    sectorTag: "Tech",
    currentPrice: 100,
  });
  const run = await saveAgentRun(db, {
    thesisId: thesis.id,
    engine: "grounded-local",
    briefing: {
      ticker,
      engine: "grounded-local",
      verdict: "原文仍待补充核对",
      convictionScore: 50,
      bullSynthesis: "客户关系稳定且复购频繁",
      bearCritique: "利润率出现明显下滑",
      accountingCheck: "检查应收账款账龄变化",
      traces: [],
      proposals,
    },
  });
  const apply = (...proposalIds: string[]) =>
    applyAgentProposalsAtomic(db, { userId, runId: run.id, proposalIds });
  return { thesis, apply };
}

it("leaves both text and additions untouched when another analyst edits the proposed field", async () => {
  const { thesis, apply } = await setup("SAME", [
    suggestion("edit", "key_debate", ""),
    suggestion("add", "catalyst_draft"),
  ]);
  const changed = "最新原文显示客户结构改变，须重估竞争格局。";
  const updated = await updateThesisStep(db, thesis.id, {
    step: "business_filter",
    status: "active",
    convictionSummary: thesis.convictionSummary,
    businessFilter: { ...thesis.businessFilter, keyDebate: changed },
  });
  await expect(apply("add", "edit")).rejects.toBeInstanceOf(StaleFieldProposalError);
  expect((await listAgentRuns(db, thesis.id))[0]?.appliedProposalIds).toEqual([]);
  const result = await getThesisById(db, thesis.id);
  expect(result?.businessFilter.keyDebate).toBe(changed);
  expect(result?.updatedAt).toBe(updated?.updatedAt);
  expect(result?.catalysts).toEqual(thesis.catalysts);
});
it("allows unrelated edits, records a single application and ignores a safe retry", async () => {
  const prop = suggestion("edit", "pre_mortem", "");
  const { thesis, apply } = await setup("OTHER", [prop]);
  const changed = "年度披露待进一步核对客户结构。";
  await updateThesisStep(db, thesis.id, {
    step: "business_filter",
    status: "active",
    convictionSummary: thesis.convictionSummary,
    businessFilter: { ...thesis.businessFilter, keyDebate: changed },
  });
  const result = await apply("edit");
  expect(result?.thesis.businessFilter).toMatchObject({
    keyDebate: changed,
    preMortem: prop.content,
  });
  const again = await apply("edit");
  expect(again?.revisions).toEqual(result?.revisions);
  expect(again?.appliedProposalIds).toEqual(["edit"]);
});
it("rejects an older proposal with no baseline rather than overwriting the analyst's work", async () => {
  const { apply } = await setup("OLD", [suggestion("p", "variant_perception")]);
  await expect(apply("p")).rejects.toBeInstanceOf(StaleFieldProposalError);
});
it("rejects competing edits to one field in the same transaction", async () => {
  const { apply } = await setup("DUP", [
    suggestion("a", "key_debate", ""),
    suggestion("b", "key_debate", ""),
  ]);
  await expect(apply("a", "b")).rejects.toBeInstanceOf(StaleFieldProposalError);
});

it("will not acknowledge a missing proposal as a successful batch", async () => {
  const { thesis, apply } = await setup("GONE", [suggestion("a", "key_debate", "")]);
  await expect(apply("a", "missing")).rejects.toBeInstanceOf(StaleFieldProposalError);
  expect((await listAgentRuns(db, thesis.id))[0]?.appliedProposalIds).toEqual([]);
});

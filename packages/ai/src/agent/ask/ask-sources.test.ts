import { getStaticSampleDossier, INTAKE_LOCAL_ONLY_MARKER } from "@kanon/core";
import { MockLanguageModelV3 } from "ai/test";
import { afterEach, expect, it, vi } from "vitest";
import { buildGroundedInvestmentMemo } from "../../copilot/grounded-fallback";
import { runThesisCopilot } from "../../copilot/run-copilot";
import * as provider from "../../models/provider-model";
import { askResearchIc, planAskExecution } from "../ask-ic";
import { streamResearchAgent } from "../run-research-agent";

const sample = getStaticSampleDossier("mu");
if (!sample) throw new Error("sample");
const input = { thesis: sample.thesis, secSnapshot: null, question: "研报库里的 HBM 需求如何？" };
const source = {
  name: "研报库",
  url: "https://example.org",
  tools: [
    {
      name: "search",
      description: "Search",
      allowed: true,
      readOnly: true,
      inputSchema: { type: "object" },
    },
    {
      name: "edit",
      description: "Edit",
      allowed: false,
      readOnly: false,
      inputSchema: { type: "object" },
    },
  ],
};
const callTool = vi.hoisted(() => vi.fn());
vi.mock("../../mcp/mcp-client", () => ({ openMcpSession: async () => ({ callTool }) }));
const usage = {
  inputTokens: { total: 2, noCache: 2, cacheRead: 0, cacheWrite: 0 },
  outputTokens: { total: 3, text: 3, reasoning: 0 },
};
const byok = { provider: "openai" as const, apiKey: "test-only" };
function modelWithLookup() {
  const stop = { finishReason: { unified: "stop" as const, raw: "stop" }, warnings: [], usage };
  const model = new MockLanguageModelV3({
    doGenerate: [
      {
        ...stop,
        content: [
          {
            type: "tool-call",
            toolName: "ext1_1_search",
            toolCallId: "c1",
            input: '{"query":"MU"}',
          },
        ],
        finishReason: { unified: "tool-calls", raw: "tool-calls" },
      },
      { ...stop, content: [{ type: "text", text: "done" }] },
      {
        ...stop,
        content: [
          {
            type: "text",
            text: JSON.stringify({
              answer: "第三方资料提到需求增加，仍需核对公司披露。",
              citations: ["外部 MCP · 研报库 · search"],
            }),
          },
        ],
      },
    ],
  });
  vi.spyOn(provider, "createProviderModel").mockReturnValue(model);
  return model;
}

afterEach(() => {
  vi.restoreAllMocks();
  callTool.mockReset();
});
it("routes Ask through authorized MCP sources and meters the lookup within the evidence limit", async () => {
  const model = modelWithLookup();
  callTool.mockResolvedValue({ text: "HBM demand is growing. ".repeat(70) });
  const result = await askResearchIc({ ...input, byok, externalSources: [source] });
  expect(callTool).toHaveBeenCalledWith("search", { query: "MU" });
  expect(result.engine).toBe("vercel-ai-sdk");
  expect(result.evidence?.[0]?.text.length).toBeLessThanOrEqual(700);
  expect(result.usage).toEqual({ promptTokens: 6, completionTokens: 9 });
  expect(JSON.stringify(model.doGenerateCalls[0])).not.toContain("ext1_2_edit");
});
it("skips both model and external lookup for restricted material in the cited hypothesis", async () => {
  const model = modelWithLookup();
  const hypotheses = input.thesis.hypotheses.map((h) => ({
    ...h,
    title: `${INTAKE_LOCAL_ONLY_MARKER}private`,
  }));
  await askResearchIc({
    ...input,
    byok,
    externalSources: [source],
    question: "哪些指标可以证伪？",
    thesis: { ...input.thesis, hypotheses },
  });
  expect(model.doGenerateCalls).toHaveLength(0);
  expect(callTool).not.toHaveBeenCalled();
});
it("retains a verified SEC passage link and never attaches an arbitrary URL", async () => {
  const documentUrl = "https://www.sec.gov/Archives/edgar/data/1/filing.htm";
  const chunk = {
    id: "id",
    accession: "abc",
    sectionCode: "mda",
    paraIndex: 0,
    text: "HBM demand increased during this quarter.",
  };
  for (const url of [documentUrl, "https://example.org/doc"]) {
    const result = await askResearchIc({
      ...input,
      warehouseChunks: [{ ...chunk, documentUrl: url }],
    });
    const excerpt = result.evidence?.find((e) => e.citation.includes("abc"));
    expect(excerpt?.text).toContain("HBM");
    if (url === documentUrl) expect(excerpt?.url).toContain(`${documentUrl}#:~:text=`);
    else expect(excerpt?.url).toBeUndefined();
  }
});

it("keeps local-only adopted financials in the workspace across Ask, IC, Copilot and external lookups", async () => {
  const model = modelWithLookup();
  if (!sample.secSnapshot) throw new Error("fixture");
  const secSnapshot = {
    ...sample.secSnapshot,
    annuals: sample.secSnapshot.annuals.map((row) => ({ ...row, localOnly: true as const })),
  };
  const p = {
    ...input,
    byok,
    secSnapshot,
    externalSources: [source],
    question: "最新年度的营收是多少？",
  };
  const answer = await askResearchIc(p);
  expect(answer).toMatchObject({ engine: "grounded-local", localOnly: true });
  const events = [];
  for await (const e of streamResearchAgent(p)) events.push(e);
  expect(events.at(-1)).toMatchObject({
    type: "briefing_ready",
    briefing: { engine: "grounded-local", localOnly: true },
  });
  const copilot = await runThesisCopilot({ ...p, action: "red_team" });
  expect(copilot.engine).toBe("grounded-local");
  expect(model.doGenerateCalls).toHaveLength(0);
  expect(model.doStreamCalls).toHaveLength(0);
  expect(callTool).not.toHaveBeenCalled();
});
it("rejects a trade instruction buried in a model checklist while preserving billable usage", async () => {
  const memo = buildGroundedInvestmentMemo(input.thesis, null);
  memo.nextQuarterChecklist[1] = "You should sell your shares now.";
  const model = new MockLanguageModelV3({
    doGenerate: {
      content: [{ type: "text", text: JSON.stringify(memo) }],
      usage,
      finishReason: { unified: "stop", raw: "stop" },
      warnings: [],
    },
  });
  vi.spyOn(provider, "createProviderModel").mockReturnValue(model);
  const result = await runThesisCopilot({ ...input, byok, action: "investment_memo" });
  expect(result).toMatchObject({
    engine: "grounded-local",
    fallbackReason: expect.stringContaining("交易"),
    usage: { promptTokens: 2, completionTokens: 3 },
  });
  expect(result.data).toEqual(buildGroundedInvestmentMemo(input.thesis, null));
});
it.each([
  "现在应该买入吗？",
  "今天要不要卖出 MU？",
  "你推荐加仓吗？",
  "Ｓｈｏｕｌｄ we buy this now?",
  "Do you recommend selling MU?",
  "明天股价会涨多少？",
])("keeps trade requests away from models, quotes and tool servers: %s", async (question) => {
  const model = modelWithLookup();
  const params = { ...input, question, byok, externalSources: [source] };
  expect(planAskExecution(params)).toMatchObject({ local: true, needsQuote: false });
  const result = await askResearchIc(params);
  expect(result.answer).toContain("拒绝提供");
  expect(model.doGenerateCalls).toHaveLength(0);
  expect(callTool).not.toHaveBeenCalled();
});
it.each([
  "上季披露买入了哪些资产？",
  "核对组合减仓条件是否有证据支撑",
  "假设利润率下降，估值情景会如何变化？",
])("keeps research questions available: %s", (question) => {
  expect(planAskExecution({ ...input, question }).local).toBe(false);
});

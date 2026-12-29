import {
  calculateValuationScenarios,
  getStaticSampleDossier,
  repriceValuationSummary,
  type ThesisDetail,
  type ThesisRevision,
} from "@kanon/core";
import { MockLanguageModelV3 } from "ai/test";
import { afterEach, describe, expect, it, vi } from "vitest";
import { buildGroundedInvestmentMemo, buildGroundedRedTeam } from "../copilot/grounded-fallback";
import { runThesisCopilot } from "../copilot/run-copilot";
import * as providerModel from "../models/provider-model";
import { marginWhatIfFact, reverseDcfGrowthLine } from "./ask/local-answer-facts";
import { askResearchIc } from "./ask-ic";
import { runQuarterlyDriftTool } from "./drift-audit-tool";
import {
  buildFullDossierContext,
  buildGuidanceAuditPacket,
  buildLocalSynthesis,
} from "./ic-context-packets";
import { runLiveMarketRegimeTool } from "./market-catalyst-tools";
import { RESEARCH_TOOL_CATALOG } from "./tools/catalog";

const UNSET = "尚未设定三情景";
const sample = getStaticSampleDossier("nvda");
if (!sample) throw new Error("Missing sample dossier");
const { secSnapshot, thesis: complete } = sample;

const starter = { eps: 6.11, peMultiple: 22 };
const input = {
  currentPrice: 134.42,
  horizonYears: 3,
  bear: starter,
  base: starter,
  bull: starter,
};
const thesis: ThesisDetail = {
  ...complete,
  currentPrice: 121.5,
  businessFilter: { ...complete.businessFilter, preMortem: "" },
  valuationInput: input,
  valuation: repriceValuationSummary(calculateValuationScenarios(input), 121.5),
};
const PLACEHOLDER = /(?<![\d.])(?:134\.42?|6\.11|22(?:×|x)|10\.6%|3\.4%)/;

function expectUnset(text: string) {
  expect(text).toContain(UNSET);
  expect(text).not.toMatch(PLACEHOLDER);
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe("model prompts for a thesis whose scenarios were never set", () => {
  it("sends the copilot the reason, not placeholder targets", async () => {
    const model = new MockLanguageModelV3({
      doGenerate: async () => {
        throw new Error("offline");
      },
    });
    vi.spyOn(providerModel, "createProviderModel").mockReturnValue(model);
    const promptFor = async (subject: ThesisDetail) => {
      await runThesisCopilot({
        action: "investment_memo",
        thesis: subject,
        secSnapshot,
        byok: { provider: "openai", apiKey: "test" },
      });
      return JSON.stringify(model.doGenerateCalls.at(-1)?.prompt);
    };
    expectUnset(await promptFor(thesis));
    const prompt = await promptFor(complete);
    expect(prompt).toContain(`中性 $${complete.valuation.base.targetPrice}`);
    expect(prompt).not.toContain(UNSET);
  });

  it("sends the committee the reason, not placeholder targets", () => {
    expectUnset(buildFullDossierContext({ thesis, secSnapshot }, { includePackets: false }));
  });
});

describe("local answers for a thesis whose scenarios were never set", () => {
  it("asks for the scenarios instead of stressing a placeholder target", () => {
    expectUnset(JSON.stringify(buildGroundedRedTeam(thesis, secSnapshot).challenges[1]));
  });

  it("keeps placeholder figures out of the memo and the committee verdict", () => {
    expectUnset(buildGroundedInvestmentMemo(thesis, secSnapshot).verdictSummary);
    expectUnset(buildLocalSynthesis(thesis, [], secSnapshot).verdict);
  });

  it("answers questions without a placeholder target", async () => {
    const question = "中性情景的安全边际是多少？";
    expectUnset((await askResearchIc({ thesis, secSnapshot, question })).answer);
  });

  it("reports a margin shift only as a relative change", () => {
    const fact = marginWhatIfFact("毛利率下降 3 个百分点会怎样", thesis, secSnapshot) ?? "";
    expectUnset(fact);
    expect(fact).toMatch(/每股价值相对变动 -?[\d.]+%/);
  });

  it("does not solve a reverse DCF from the starter multiple", () => {
    expect(reverseDcfGrowthLine(thesis, secSnapshot)).toBe(
      "尚未设定三情景，暂未测算 Reverse-DCF 隐含增速",
    );
  });
});

describe("research tools for a thesis whose scenarios were never set", () => {
  it("names the unset scenarios in the reverse-DCF finding and its proposal", async () => {
    const tool = RESEARCH_TOOL_CATALOG.find((t) => t.name === "stress_test_reverse_dcf");
    const result = await tool?.execute({ thesis, secSnapshot }, {});
    expectUnset(result?.finding ?? "");
    expectUnset(result?.proposal?.content ?? "");
  });

  it("reports the gap in the diagnosis without quoting the placeholder target", async () => {
    const tool = RESEARCH_TOOL_CATALOG.find((t) => t.name === "diagnose_thesis");
    const result = await tool?.execute({ thesis, secSnapshot }, { limit: 20 });
    expect(result?.finding).toContain("三情景还没有设定");
    expectUnset(result?.finding ?? "");
  });

  it("gives the right reason for a missing entry price", () => {
    expect(runLiveMarketRegimeTool(thesis, null).finding).toBe(`15% 安全买点无法计算：${UNSET}。`);
  });

  it("says a past review had no target instead of printing an empty price", () => {
    const packet = (baseTargetAtReview: number | null) =>
      buildGuidanceAuditPacket(
        thesis.ticker,
        [],
        [
          {
            id: "review-1",
            thesisId: thesis.id,
            quarterLabel: "FY26 Q1",
            summary: "毛利率维持高位",
            hypothesisVerdicts: [],
            priceAtReview: 121.5,
            baseTargetAtReview,
            createdAt: "2026-12-01T00:00:00.000Z",
          },
        ],
      );
    expect(packet(null)).toContain(`目标价 —（${UNSET}）`);
    expect(packet(null)).not.toContain("null");
    expect(packet(208)).toContain("目标价 $208 (时价 $121.5)");
  });

  it("does not measure target drift from the starter revision", () => {
    const revision = (id: string, bearTarget: number, target: number): ThesisRevision => ({
      id,
      thesisId: thesis.id,
      step: "valuation",
      summary: "修订",
      currentPrice: 134.42,
      baseTargetPrice: target,
      riskRewardRatio: null,
      readinessScore: 10,
      createdAt: "2026-12-01T00:00:00.000Z",
      snapshot: {
        currentPrice: 134.42,
        bearTarget,
        baseTarget: target,
        bullTarget: target,
        baseEps: 6.11,
        basePe: 22,
        riskRewardRatio: null,
        readinessScore: 10,
        hypotheses: [],
      },
    });
    const first = revision("r1", 134.42, 134.42);
    const second = revision("r2", 90, 200);
    const drift = (revisions: ThesisRevision[]) =>
      runQuarterlyDriftTool({ thesis, reviews: [], revisions }).finding;
    expect(drift([second, first])).toContain("尚无跨期目标价漂移记录");
    expect(drift([revision("r3", 90, 220), second, first])).toContain("$200.0 → $220.0");
  });
});

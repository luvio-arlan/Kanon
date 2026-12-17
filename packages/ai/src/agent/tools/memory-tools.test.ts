import { getStaticSampleDossier, type SavedAgentRun } from "@kanon/core";
import { expect, it } from "vitest";
import { priorReviewFinding } from "./memory-tools";

const sample = getStaticSampleDossier("nvda");
if (!sample) throw new Error("Missing NVDA sample");
const thesis = { ...sample.thesis, currentPrice: 110 };

const proposal = (id: string, title: string) => ({
  id,
  target: "exit_rule" as const,
  title,
  content: "下期核对经营现金流与资本开支。",
  rationale: "现金流背离利润。",
  citation: "SEC 10-K",
});

const priorRun: SavedAgentRun = {
  id: "run-1",
  thesisId: thesis.id,
  engine: "grounded-local",
  fallbackReason: null,
  appliedProposalIds: ["p1"],
  createdAt: "2026-11-01T00:00:00.000Z",
  briefing: {
    ticker: thesis.ticker,
    engine: "grounded-local",
    verdict: "维持观察，安全边际不足。",
    convictionScore: 60,
    bullSynthesis: "数据中心需求强劲。",
    bearCritique: "估值已反映乐观情景。",
    accountingCheck: "现金流质量稳定。",
    traces: [],
    proposals: [proposal("p1", "增补离场条件"), proposal("p2", "下调毛利率假设")],
    priceBasis: 100,
  },
};

it("says this is the first review when no prior run exists", () => {
  const out = priorReviewFinding({ thesis, secSnapshot: null });
  expect(out.finding).toContain("首次审阅");
  expect(out.factual).toBe(true);
});

it("recalls the verdict, pending proposals, revisions and price drift since", () => {
  const revisions = ["2026-10-01T00:00:00.000Z", "2026-11-15T00:00:00.000Z"].map(
    (createdAt, i) => ({
      id: `rev-${i}`,
      thesisId: thesis.id,
      step: "valuation" as const,
      summary: "调整估值假设",
      currentPrice: 100,
      baseTargetPrice: 120,
      riskRewardRatio: null,
      readinessScore: 70,
      createdAt,
    }),
  );
  const out = priorReviewFinding({ thesis, secSnapshot: null, priorRun, revisions });
  expect(out.citation).toBe("KANON 审阅记录 · 2026-11-01");
  expect(out.finding).toContain("维持观察");
  expect(out.finding).toContain("已采纳 1 条");
  expect(out.finding).toContain("「下调毛利率假设」");
  expect(out.finding).not.toContain("「增补离场条件」");
  expect(out.finding).toContain("修订 1 次");
  expect(out.finding).toContain("+10.0%");
});

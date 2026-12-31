import { describe, expect, it } from "vitest";
import { isStarterConviction } from "../../../math/research-readiness";
import { calculateValuationScenarios } from "../../../math/valuation-scenarios";
import {
  buildNewThesisRow,
  buildStarterHypotheses,
  buildStarterValuation,
} from "./thesis-starters";

describe("new-thesis starters never masquerade as finished research", () => {
  it("prices all three cases at today's multiple, so edge is 0% until the user calibrates", () => {
    const v = buildStarterValuation("t", 678.12, 7.59);
    expect(v.bearEps).toBe(v.baseEps);
    expect(v.baseEps).toBe(v.bullEps);
    expect(v.bearPe).toBe(v.basePe);
    expect(v.basePe).toBe(v.bullPe);
    const summary = calculateValuationScenarios({
      currentPrice: 678.12,
      horizonYears: 3,
      bear: { eps: v.bearEps, peMultiple: v.bearPe, probability: v.bearProb },
      base: { eps: v.baseEps, peMultiple: v.basePe, probability: v.baseProb },
      bull: { eps: v.bullEps, peMultiple: v.bullPe, probability: v.bullProb },
    });
    expect(Math.abs(summary.base.returnPct)).toBeLessThan(0.5);
    expect(summary.bear.targetPrice).toBe(summary.bull.targetPrice);
  });

  it("falls back to a neutral 20× when no reported EPS exists", () => {
    const v = buildStarterValuation("t", 100);
    expect(v.baseEps).toBe(5);
    expect(v.basePe).toBe(20);
  });

  it("stores only observed prices and keeps their original labels", () => {
    expect(buildStarterValuation("t", 260).priceHistory).toEqual([]);
    const observed = [
      { label: "2026-03", price: 235 },
      { label: "2026-04", price: 248 },
    ];
    expect(buildStarterValuation("t", 260, undefined, observed).priceHistory).toEqual(observed);
  });

  it("leaves evidence notes blank so step 2 stays open", () => {
    expect(buildStarterHypotheses("t", "Acme").every((h) => h.note === "")).toBe(true);
  });

  it("recognises the creation prompt as a to-do, never as the user's thesis", () => {
    const row = buildNewThesisRow("t", "u", 1, {
      ticker: "MU",
      companyName: "Micron",
      sectorTag: "x",
      currentPrice: 1,
    } as Parameters<typeof buildNewThesisRow>[3]);
    expect(isStarterConviction(row.convictionSummary)).toBe(true);
    expect(isStarterConviction("HBM 供给紧张支撑 3 年盈利中枢上移")).toBe(false);
  });

  it("uses AI-drafted hypotheses when supplied, still with blank notes", () => {
    const drafts = [
      { title: "HBM 供给紧张维持溢价", metricLabel: "DRAM 毛利率", threshold: "> 40%" },
      { title: "库存周期不再恶化", metricLabel: "库存天数", threshold: "< 120 天" },
      { title: "资本开支不侵蚀自由现金流", metricLabel: "CapEx / 营收", threshold: "< 35%" },
    ];
    const hyps = buildStarterHypotheses("t", "Micron", drafts);
    expect(hyps.map((h) => h.title)).toEqual(drafts.map((d) => d.title));
    expect(hyps.every((h) => h.note === "" && h.status === "watching")).toBe(true);
  });
});

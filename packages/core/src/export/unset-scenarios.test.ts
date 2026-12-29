import { describe, expect, it } from "vitest";
import { getStaticSampleDossier } from "../db/seeds/sample-dossiers";
import { diagnoseThesis } from "../math/diagnosis/diagnose-thesis";
import {
  describeUnsetScenarios,
  reportRevisionScenarios,
  reportScenarioRow,
  reportThesisScenarios,
} from "../math/display/scenario-report";
import { calculateImpliedExpectations } from "../math/implied-expectations";
import { diffThesisRevisions } from "../math/institutional/thesis-revision-diff";
import { calculateValuationScenarios, repriceValuationSummary } from "../math/valuation-scenarios";
import type { ThesisDetail, ThesisRevision } from "../schemas/research";
import {
  formatGoogleDocHtml,
  formatPortfolioCsv,
  formatThesisArchiveJson,
  formatThesisMarkdown,
} from "./formatters";

const REASON = "—（尚未设定三情景）";
const dossier = getStaticSampleDossier("nvda");
if (!dossier) throw new Error("missing sample");
const { secSnapshot, thesis: complete } = dossier;

const starter = { eps: 6.11, peMultiple: 22 };
const input = {
  currentPrice: 134.42,
  horizonYears: 3,
  bear: { ...starter, probability: 0.25 },
  base: { ...starter, probability: 0.5 },
  bull: { ...starter, probability: 0.25 },
};
const LIVE_PRICE = 121.5;
const thesis: ThesisDetail = {
  ...complete,
  currentPrice: LIVE_PRICE,
  disciplineEntries: [],
  valuationInput: input,
  valuation: repriceValuationSummary(calculateValuationScenarios(input), LIVE_PRICE),
};
const PLACEHOLDER = /(?<![\d.])(?:134\.42|6\.11|22x|10\.6%|3\.4%)/;

function revision(id: string, target: number, bear = target): ThesisRevision {
  return {
    id,
    thesisId: thesis.id,
    step: "create",
    summary: "建档",
    currentPrice: 134.42,
    baseTargetPrice: target,
    riskRewardRatio: 0,
    readinessScore: 10,
    createdAt: "2026-12-01T00:00:00.000Z",
    snapshot: {
      currentPrice: 134.42,
      bearTarget: bear,
      baseTarget: target,
      bullTarget: target,
      baseEps: 6.11,
      basePe: 22,
      riskRewardRatio: 0,
      readinessScore: 10,
      hypotheses: [],
    },
  };
}

describe("exports of a thesis whose scenarios were never set", () => {
  it("prints the reason instead of a scenario table in Markdown", () => {
    const md = formatThesisMarkdown(thesis, { secSnapshot });
    expect(md).toContain(REASON);
    expect(md).not.toMatch(PLACEHOLDER);
    expect(md).not.toContain("| 中性 |");
    expect(md).not.toContain("隐含复合增速");
  });

  it("prints the reason instead of a scenario table in HTML", () => {
    const html = formatGoogleDocHtml(thesis, { secSnapshot });
    expect(html).toContain(`<strong>期望目标价：</strong>${REASON}`);
    expect(html).not.toMatch(PLACEHOLDER);
    expect(html).not.toContain("<td>中性</td>");
    expect(html).not.toContain("市场隐含 EPS 增速");
  });

  it("keeps every CSV valuation cell missing and the columns aligned", () => {
    const [header = "", row = ""] = formatPortfolioCsv([thesis]).replace("\uFEFF", "").split("\n");
    const cells = row.split(",");
    const at = header.split(",").indexOf("悲观目标");
    expect(cells).toHaveLength(header.split(",").length);
    expect(cells.slice(at, at + 8)).toEqual([REASON, REASON, REASON, "—", "—", "—", "—", "—"]);
  });

  it("derives no expectations in the JSON archive but keeps it restorable", () => {
    const archive = JSON.parse(formatThesisArchiveJson(thesis, { secSnapshot }));
    expect(Object.values(archive.expectations).filter((v) => typeof v === "number")).toEqual([]);
    expect(archive.thesis.valuationInput).toEqual(input);
  });

  it("still exports the figures of a complete scenario set", () => {
    const target = complete.valuation.base.targetPrice.toFixed(2);
    expect(formatThesisMarkdown(complete)).toContain(target);
    expect(formatGoogleDocHtml(complete)).toContain(target);
    expect(formatPortfolioCsv([complete])).toContain(target);
  });
});

describe("structured payloads of a thesis whose scenarios were never set", () => {
  it("nulls every scenario figure and carries the reason", () => {
    expect(describeUnsetScenarios(thesis.valuation)).toBe(REASON);
    expect(reportScenarioRow(thesis.valuation)).toEqual({
      baseTargetPrice: null,
      riskRewardRatio: null,
      baseCagrPct: null,
      scenarioGap: "尚未设定三情景",
    });
    const reported = reportThesisScenarios(thesis);
    expect(reported.valuation).toMatchObject({
      currentPrice: LIVE_PRICE,
      expectedTargetPrice: null,
      convictionZone: null,
      base: { eps: null, targetPrice: null, cagrPct: null, returnPct: null },
      scenarioGap: "尚未设定三情景",
    });
    expect(reported.valuationInput.base).toMatchObject({ eps: null, peMultiple: null });
  });

  it("passes a complete scenario set through unchanged", () => {
    expect(describeUnsetScenarios(complete.valuation)).toBeNull();
    const reported = reportThesisScenarios(complete);
    expect(reported.valuation).toEqual({ ...complete.valuation, scenarioGap: null });
    expect(reported.valuationInput).toEqual(complete.valuationInput);
    expect(reportScenarioRow(complete.valuation).baseCagrPct).toBe(complete.valuation.base.cagrPct);
  });

  it("does not present the starter revision as an earlier target", () => {
    const first = revision("rev-1", 134.42);
    const later = revision("rev-2", 200, 90);
    expect(reportRevisionScenarios(first)).toMatchObject({
      baseTargetPrice: null,
      riskRewardRatio: null,
      snapshot: { baseTarget: null, baseEps: null, basePe: null, currentPrice: 134.42 },
      scenarioGap: "尚未设定三情景",
    });
    expect(reportRevisionScenarios(later)).toEqual({ ...later, scenarioGap: null });
    expect(diffThesisRevisions(first, later).targetPrices.base).toEqual({
      before: null,
      after: 200,
      delta: null,
    });
  });
});

describe("analysis of a thesis whose scenarios were never set", () => {
  it("derives no implied or assumed growth from the starter EPS and multiple", () => {
    const exp = calculateImpliedExpectations({ summary: thesis.valuation, trailingEps: 5 });
    expect(exp.impliedEpsAtBasePe).toBeNull();
    expect(exp.impliedEpsCagrPct).toBeNull();
    expect(exp.baseEpsCagrPct).toBeNull();
  });

  it("does not blame the starter multiple for the upside", () => {
    const report = diagnoseThesis({ thesis, secSnapshot, today: "2026-12-29" });
    expect(report.findings.map((f) => f.id)).not.toContain("rerating-dependent");
    expect(report.skipped).toContainEqual({
      check: "倍数与增速拆解",
      reason: "尚未设定三情景",
    });
  });
});

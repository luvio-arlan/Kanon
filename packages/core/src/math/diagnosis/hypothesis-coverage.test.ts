import { describe, expect, it } from "vitest";
import { getStaticSampleDossier } from "../../db/seeds/sample-dossiers";
import type { ThesisDetail } from "../../schemas/research";
import type { Hypothesis } from "../../schemas/thesis";
import { calculateResearchReadiness } from "../research-readiness";
import { diagnoseThesis } from "./diagnose-thesis";

const TODAY = "2026-12-27";
const BLANK: Partial<Hypothesis> = { status: "watching", kpiRule: null, checkBy: null };

function sample(patch: Partial<Hypothesis>, overrides: Partial<ThesisDetail> = {}): ThesisDetail {
  const dossier = getStaticSampleDossier("nvda");
  if (!dossier) throw new Error("missing sample");
  const { thesis } = dossier;
  return {
    ...thesis,
    hypotheses: thesis.hypotheses.map((h) => ({ ...h, ...BLANK, ...patch })),
    ...overrides,
  };
}

function findingIds(thesis: ThesisDetail): string[] {
  return diagnoseThesis({ thesis, today: TODAY }).findings.map((f) => f.id);
}

describe("a hypothesis needs a date, an answer and a source", () => {
  it("asks for a check date only while nothing else can settle the hypothesis", () => {
    expect(findingIds(sample({}))).toContain("hypothesis-undated");
    expect(findingIds(sample({ checkBy: "2027-03-01" }))).not.toContain("hypothesis-undated");
    expect(findingIds(sample({ status: "validated" }))).not.toContain("hypothesis-undated");
    const measured = { metricKey: "grossMarginPct", operator: ">=", targetValue: 70 } as const;
    expect(findingIds(sample({ kpiRule: measured }))).not.toContain("hypothesis-undated");
  });

  it("raises a hypothesis whose check date has arrived without a verdict", () => {
    expect(findingIds(sample({ checkBy: TODAY }))).toContain("hypothesis-due");
    expect(findingIds(sample({ checkBy: "2026-12-28" }))).not.toContain("hypothesis-due");
    expect(findingIds(sample({ checkBy: TODAY, status: "validated" }))).not.toContain(
      "hypothesis-due",
    );
  });

  it("counts evidence per hypothesis, so one settled check cannot cover them all", () => {
    const linked = sample({});
    const oneCheck = linked.crossChecks.slice(0, 1);
    expect(findingIds({ ...linked, crossChecks: oneCheck })).toContain("hypothesis-unsupported");
    expect(findingIds(linked)).not.toContain("hypothesis-unsupported");
    expect(findingIds({ ...linked, crossChecks: [] })).not.toContain("hypothesis-unsupported");
  });

  it("does not call step one finished without a view that differs from the market", () => {
    const thesis = sample({});
    const same = { ...thesis.businessFilter, variantPerception: "" };
    expect(calculateResearchReadiness(thesis).steps[0].complete).toBe(true);
    const step = calculateResearchReadiness({ ...thesis, businessFilter: same }).steps[0];
    expect(step.complete).toBe(false);
    expect(step.hint).toBe("待写与市场的分歧");
  });
});

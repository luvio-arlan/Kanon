import { expect, it } from "vitest";
import type { RevisionSnapshot, ThesisRevision } from "../../schemas/research";
import { diffThesisRevisions } from "./thesis-revision-diff";

const hypothesis = (title: string) => ({ title, status: "watching" as const, threshold: "10" });
const snapshot: RevisionSnapshot = {
  currentPrice: 10,
  baseEps: 2,
  basePe: 5,
  bearTarget: 8,
  baseTarget: 10,
  bullTarget: 14,
  readinessScore: 50,
  riskRewardRatio: 2,
  hypotheses: [hypothesis("Z"), hypothesis("B"), hypothesis("A")],
};
const from: ThesisRevision = {
  id: "old",
  thesisId: "t",
  createdAt: "2025-01-01",
  step: "create",
  currentPrice: 10,
  baseTargetPrice: 10,
  riskRewardRatio: 2,
  readinessScore: 50,
  summary: "old",
  snapshot,
};

it("diffs enriched and legacy revisions in title order without imputing missing values", () => {
  const to: ThesisRevision = {
    ...from,
    id: "new",
    step: "valuation",
    readinessScore: 60,
    snapshot: {
      ...snapshot,
      baseProb: 0,
      baseTarget: 12.123456,
      preMortem: "",
      hypotheses: [
        hypothesis("D"),
        { ...hypothesis("B"), status: "warning", threshold: "12" },
        hypothesis("C"),
      ],
    },
  };
  const diff = diffThesisRevisions(from, to);
  expect(diff.meta).toMatchObject({
    fromRevisionId: "old",
    toRevisionId: "new",
    readinessDelta: 10,
  });
  expect(diff.targetPrices.base).toEqual({ before: 10, after: 12.123456, delta: 2.1235 });
  expect(diff.probabilities.base).toEqual({ before: null, after: 0, delta: null });
  expect(diff.preMortem).toEqual({ before: null, after: "", changed: true });
  expect(diff.variantPerception.changed).toBe(false);
  expect(diff.hypotheses).toEqual({
    added: [hypothesis("C"), hypothesis("D")],
    removed: [hypothesis("A"), hypothesis("Z")],
    changed: [
      {
        title: "B",
        statusBefore: "watching",
        statusAfter: "warning",
        thresholdBefore: "10",
        thresholdAfter: "12",
      },
    ],
  });
});

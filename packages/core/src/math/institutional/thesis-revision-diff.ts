import type { RevisionSnapshot, ThesisRevision } from "../../schemas/research";
import { reportRevisionScenarios } from "../display/scenario-report";
import { roundTo } from "../valuation-scenarios";

function numbers(before: number | null = null, after: number | null = null) {
  return {
    before,
    after,
    delta: before === null || after === null ? null : roundTo(after - before, 4),
  };
}

function text(before: string | null = null, after: string | null = null) {
  return { changed: before !== after, before, after };
}

type Hypothesis = RevisionSnapshot["hypotheses"][number];

function byTitle(items: Hypothesis[]) {
  return new Map(items.map((item) => [item.title, item]));
}

function compareHypotheses(before: Hypothesis[] = [], after: Hypothesis[] = []) {
  const prev = byTitle(before);
  const next = byTitle(after);
  const added: Hypothesis[] = [];
  const removed: Hypothesis[] = [];
  const changed = [];
  for (const title of [...new Set([...prev.keys(), ...next.keys()])].sort()) {
    const a = prev.get(title);
    const b = next.get(title);
    if (!a && b) added.push(b);
    if (a && !b) removed.push(a);
    if (a && b && (a.status !== b.status || a.threshold !== b.threshold)) {
      changed.push({
        title,
        statusBefore: a.status,
        statusAfter: b.status,
        thresholdBefore: a.threshold,
        thresholdAfter: b.threshold,
      });
    }
  }
  return { added, removed, changed };
}

export function diffThesisRevisions(fromRev: ThesisRevision, toRev: ThesisRevision) {
  const from = reportRevisionScenarios(fromRev);
  const to = reportRevisionScenarios(toRev);
  const a = from.snapshot;
  const b = to.snapshot;
  return {
    meta: {
      fromRevisionId: fromRev.id,
      toRevisionId: toRev.id,
      fromCreatedAt: fromRev.createdAt,
      toCreatedAt: toRev.createdAt,
      fromStep: fromRev.step,
      toStep: toRev.step,
      readinessDelta: roundTo(toRev.readinessScore - fromRev.readinessScore, 4),
    },
    targetPrices: {
      bear: numbers(a?.bearTarget, b?.bearTarget),
      base: numbers(a?.baseTarget ?? from.baseTargetPrice, b?.baseTarget ?? to.baseTargetPrice),
      bull: numbers(a?.bullTarget, b?.bullTarget),
    },
    probabilities: {
      bear: numbers(a?.bearProb, b?.bearProb),
      base: numbers(a?.baseProb, b?.baseProb),
      bull: numbers(a?.bullProb, b?.bullProb),
    },
    hypotheses: compareHypotheses(a?.hypotheses, b?.hypotheses),
    preMortem: text(a?.preMortem, b?.preMortem),
    variantPerception: text(a?.variantPerception, b?.variantPerception),
  };
}

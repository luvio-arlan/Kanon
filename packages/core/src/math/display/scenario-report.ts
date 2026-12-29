import type {
  QuarterlyReview,
  RevisionSnapshot,
  ThesisDetail,
  ThesisRevision,
} from "../../schemas/research";
import type { ValuationScenarioSummary } from "../../schemas/thesis";
import { UNSET_SCENARIO_REASON } from "../implied-expectations";
import { isUntouchedScenarioSet, MISSING_VALUE, summarizeScenarioTargets } from "./display-format";

type ScenarioTargets = Pick<ValuationScenarioSummary, "bear" | "base" | "bull">;
type Nullable<T> = { [K in keyof T]: T[K] | null };

export const UNSET_SCENARIOS_LABEL = `${MISSING_VALUE}（${UNSET_SCENARIO_REASON}）`;

export function describeUnsetScenarios(
  summary: Parameters<typeof isUntouchedScenarioSet>[0],
): string | null {
  return isUntouchedScenarioSet(summary) ? UNSET_SCENARIOS_LABEL : null;
}

function scenarioGap(unset: boolean): string | null {
  return unset ? UNSET_SCENARIO_REASON : null;
}

export function reportScenarioRow(summary: ValuationScenarioSummary) {
  const unset = isUntouchedScenarioSet(summary);
  return {
    ...summarizeScenarioTargets(summary),
    baseCagrPct: unset ? null : summary.base.cagrPct,
    scenarioGap: scenarioGap(unset),
  };
}

function nullFields<T extends object>(value: T): Nullable<T> {
  return Object.fromEntries(Object.keys(value).map((key) => [key, null])) as Nullable<T>;
}

function nullCases<T extends { bear: object; base: object; bull: object }>(input: T) {
  return {
    bear: nullFields<T["bear"]>(input.bear),
    base: nullFields<T["base"]>(input.base),
    bull: nullFields<T["bull"]>(input.bull),
  };
}

export function reportScenarioValuation(summary: ValuationScenarioSummary) {
  if (!isUntouchedScenarioSet(summary)) return { ...summary, scenarioGap: scenarioGap(false) };
  const { currentPrice, horizonYears, modelPrice, bear, base, bull, ...derived } = summary;
  return {
    currentPrice,
    horizonYears,
    ...(modelPrice === undefined ? {} : { modelPrice }),
    ...nullCases<ScenarioTargets>({ bear, base, bull }),
    ...nullFields(derived),
    scenarioGap: scenarioGap(true),
  };
}

export function reportThesisScenarios(thesis: ThesisDetail) {
  const { valuation, valuationInput } = thesis;
  return {
    ...thesis,
    valuation: reportScenarioValuation(valuation),
    valuationInput: isUntouchedScenarioSet(valuation)
      ? { ...valuationInput, ...nullCases(valuationInput) }
      : valuationInput,
  };
}

export function isUnsetRevision(revision: Pick<ThesisRevision, "snapshot">): boolean {
  const { snapshot } = revision;
  if (!snapshot) return false;
  return isUntouchedScenarioSet({
    bear: { targetPrice: snapshot.bearTarget },
    base: { targetPrice: snapshot.baseTarget },
    bull: { targetPrice: snapshot.bullTarget },
  });
}

const UNSET_SNAPSHOT = {
  bearTarget: null,
  baseTarget: null,
  bullTarget: null,
  bearProb: null,
  baseProb: null,
  bullProb: null,
  baseEps: null,
  basePe: null,
  riskRewardRatio: null,
} satisfies Nullable<Partial<RevisionSnapshot>>;

export function reportRevisionScenarios(revision: ThesisRevision) {
  if (!isUnsetRevision(revision)) return { ...revision, scenarioGap: scenarioGap(false) };
  return {
    ...revision,
    baseTargetPrice: null,
    riskRewardRatio: null,
    snapshot: { ...revision.snapshot, ...UNSET_SNAPSHOT },
    scenarioGap: scenarioGap(true),
  };
}

export function clearPlaceholderTarget(
  target: number | null,
  summary: Parameters<typeof isUntouchedScenarioSet>[0],
): number | null {
  if (target === null || !isUntouchedScenarioSet(summary)) return target;
  return Math.abs(target - summary.base.targetPrice) < 0.005 ? null : target;
}

export function reportReviewScenarios(review: QuarterlyReview) {
  return { ...review, scenarioGap: scenarioGap(review.baseTargetAtReview === null) };
}

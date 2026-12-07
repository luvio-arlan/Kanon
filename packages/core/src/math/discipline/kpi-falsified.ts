import type { Hypothesis } from "../../schemas/thesis";
import type { SecAnnualFinancial, SecQuarterlyFinancial } from "../../schemas/v4-extensions";
import { evaluateHypothesisKpi } from "../models/hypothesis-evaluator";
import { type DisciplineSignal, quietSignal } from "./discipline-gate";

export interface KpiFalsifiedInput {
  ticker: string;
  hypotheses: readonly Hypothesis[];
  annuals: readonly SecAnnualFinancial[];
  quarterlies: readonly SecQuarterlyFinancial[];
  previousKey: string | null;
}

/**
 * Re-runs every Step 2 machine-readable KPI rule against the latest SEC data. Key = sorted ids of
 * hypotheses whose rule currently fails; fires only when a hypothesis newly flips to 「削弱」.
 */
export function evaluateKpiFalsified(input: KpiFalsifiedInput): DisciplineSignal {
  const failing = input.hypotheses.flatMap((h) => {
    const evaluation = evaluateHypothesisKpi(h, input.annuals, input.quarterlies);
    return evaluation?.passed === false ? [{ hypothesis: h, evaluation }] : [];
  });
  if (failing.length === 0) return quietSignal(null);
  const key = failing
    .map((f) => f.hypothesis.id)
    .sort()
    .join(",");
  const previous = new Set(input.previousKey ? input.previousKey.split(",") : []);
  const flipped = failing.filter((f) => !previous.has(f.hypothesis.id));
  if (flipped.length === 0) return quietSignal(key);
  const first = flipped[0];
  if (!first) return quietSignal(key);
  const more = flipped.length > 1 ? ` 等 ${flipped.length} 条` : "";
  return {
    key,
    fire: true,
    severity: "critical",
    title: `${input.ticker} 假设 KPI 证伪：${first.hypothesis.title.slice(0, 40)}${more}`,
    body: flipped
      .map((f) => `${f.hypothesis.title}：${f.evaluation.verdictText}，判定为「削弱」。`)
      .join("\n"),
  };
}

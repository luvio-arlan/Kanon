import { roundTo } from "../valuation-scenarios";
import { type DisciplineSignal, quietSignal } from "./discipline-gate";

export interface PositionLimitInput {
  ticker: string;
  /** Ledger NAV weight in %; null when the position cannot be valued (no price / no FX) — never guessed. */
  weightPct: number | null;
  limitPct: number;
  previousKey: string | null;
}

/** Fires on the transition into `weight > limit` (key `breach`); falling back under the cap re-arms it. */
export function evaluatePositionLimit(input: PositionLimitInput): DisciplineSignal {
  if (input.weightPct === null || !(input.limitPct > 0)) return quietSignal(input.previousKey);
  if (input.weightPct <= input.limitPct) return quietSignal(null);
  if (input.previousKey === "breach") return quietSignal("breach");
  const weight = roundTo(input.weightPct, 1);
  const limit = roundTo(input.limitPct, 1);
  return {
    key: "breach",
    fire: true,
    severity: "warn",
    title: `${input.ticker} 仓位 ${weight}% 超过上限 ${limit}%`,
    body: `按账本市值计算，单票权重 ${weight}%，档案仓位上限 ${limit}%。`,
  };
}

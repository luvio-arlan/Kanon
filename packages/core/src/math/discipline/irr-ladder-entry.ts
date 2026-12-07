import type { ValuationScenarioSummary } from "../../schemas/thesis";
import { calculateHurdleLadder } from "../hurdle-ladder";
import { type DisciplineSignal, quietSignal } from "./discipline-gate";

export interface IrrLadderEntryInput {
  ticker: string;
  summary: ValuationScenarioSummary;
  price: number;
  previousKey: string | null;
  hurdles?: readonly number[];
}

/**
 * Fires when the latest price enters a higher Step 4 IRR hurdle rung than last seen (key = highest met
 * hurdle %). Drifting back to a lower rung only lowers the key; it never fires.
 */
export function evaluateIrrLadderEntry(input: IrrLadderEntryInput): DisciplineSignal {
  if (!(input.price > 0) || !(input.summary.base.targetPrice > 0)) return quietSignal(null);
  const ladder = calculateHurdleLadder(
    { ...input.summary, currentPrice: input.price },
    input.hurdles,
  );
  const met = ladder.rungs.filter((r) => r.met);
  const top = met.reduce<(typeof met)[number] | null>(
    (best, r) => (best === null || r.hurdlePct > best.hurdlePct ? r : best),
    null,
  );
  if (!top) return quietSignal(null);
  const key = String(top.hurdlePct);
  const prevPct = input.previousKey === null ? null : Number(input.previousKey);
  const fire = prevPct === null || !Number.isFinite(prevPct) || top.hurdlePct > prevPct;
  if (!fire) return quietSignal(key);
  return {
    key,
    fire: true,
    severity: "warn",
    title: `${input.ticker} 价格进入 ${top.hurdlePct}% IRR 区间`,
    body: `现价 $${input.price.toFixed(2)}，${top.hurdlePct}% 年化门槛对应买点 $${top.entryPrice.toFixed(2)}（中性目标价 $${ladder.baseTargetPrice.toFixed(2)}，${ladder.horizonYears} 年）。`,
  };
}

import type { ValuationScenarioSummary } from "../../schemas/thesis";
import { tickerPricePrefix } from "../display/price-prefix";
import { calculateHurdleLadder } from "../hurdle-ladder";
import { type DisciplineSignal, quietSignal } from "./discipline-gate";

export interface IrrLadderEntryInput {
  ticker: string;
  summary: ValuationScenarioSummary;
  price: number;
  previousKey: string | null;
  hurdles?: readonly number[];
}

export function evaluateIrrLadderEntry(input: IrrLadderEntryInput): DisciplineSignal {
  if (!(input.price > 0) || !(input.summary.base.targetPrice > 0)) return quietSignal(null);
  const ladder = calculateHurdleLadder(
    { ...input.summary, currentPrice: input.price },
    input.hurdles,
  );
  if (!ladder) return quietSignal(null);
  const met = ladder.rungs.filter((r) => r.met);
  const top = met.reduce<(typeof met)[number] | null>(
    (best, r) => (best === null || r.hurdlePct > best.hurdlePct ? r : best),
    null,
  );
  if (!top) return quietSignal(null);
  const key = String(top.hurdlePct);
  const cur = tickerPricePrefix(input.ticker);
  const prevPct = input.previousKey === null ? null : Number(input.previousKey);
  const fire = prevPct === null || !Number.isFinite(prevPct) || top.hurdlePct > prevPct;
  if (!fire) return quietSignal(key);
  return {
    key,
    fire: true,
    severity: "warn",
    title: `${input.ticker} 价格进入 ${top.hurdlePct}% IRR 区间`,
    body: `现价 ${cur}${input.price.toFixed(2)}，${top.hurdlePct}% 年化门槛对应买点 ${cur}${top.entryPrice.toFixed(2)}（中性目标价 ${cur}${ladder.baseTargetPrice.toFixed(2)}，${ladder.horizonYears} 年）。`,
  };
}

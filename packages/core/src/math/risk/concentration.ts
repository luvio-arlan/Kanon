import type { ThesisDetail } from "../../schemas/research";
import { roundTo } from "../valuation-scenarios";

export function computeHhi(
  weighted: readonly Pick<ThesisDetail, "currentWeightPct">[],
  totalWeight: number,
) {
  if (totalWeight <= 0) return { hhi: 0, label: "空仓观察" };
  const denominator = Math.max(100, totalWeight);
  let sumSq = 0;
  for (const t of weighted) {
    const share = (t.currentWeightPct / denominator) * 100;
    sumSq += share * share;
  }
  const hhi = Math.round(sumSq);
  const label = hhi >= 5000 ? "极高集中" : hhi >= 2800 ? "集中持仓" : "均衡分散";
  return { hhi, label };
}

export function describeCashCushion(cashBufferPct: number): string {
  if (cashBufferPct <= 0) return "无现金缓冲：估值下压 20% 全额传导至组合净值";
  const absorbed = roundTo((cashBufferPct / 100) * 20, 1);
  return `现金 ${cashBufferPct}% 不受估值冲击，少承受约 ${absorbed} 个百分点`;
}

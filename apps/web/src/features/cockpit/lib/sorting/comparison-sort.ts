import {
  calculateImpliedExpectations,
  calculateResearchReadiness,
  compareOddsDesc,
  type ThesisDetail,
} from "@kanon/core";

export type ComparisonSortKey = "odds" | "cagr" | "margin" | "downside" | "readiness";
export type ComparisonSortDir = "desc" | "asc";

export const COMPARISON_SORT_COLS: ReadonlyArray<{ key: ComparisonSortKey; label: string }> = [
  { key: "cagr", label: "年化 CAGR" },
  { key: "margin", label: "安全边际" },
  { key: "downside", label: "悲观回撤" },
  { key: "odds", label: "赔率比" },
  { key: "readiness", label: "成熟度" },
];

function getComparisonSortMetric(
  thesis: ThesisDetail,
  key: Exclude<ComparisonSortKey, "odds">,
): number | null {
  if (key === "cagr") return thesis.valuation.base.cagrPct;
  if (key === "margin") {
    return calculateImpliedExpectations({ summary: thesis.valuation }).marginOfSafetyPct;
  }
  if (key === "downside") return -thesis.valuation.downsidePct;
  return calculateResearchReadiness(thesis).scorePct;
}

export function compareForComparisonTable(
  a: ThesisDetail,
  b: ThesisDetail,
  key: ComparisonSortKey,
  dir: ComparisonSortDir,
): number {
  if (key === "odds") {
    const desc = compareOddsDesc(a.valuation.riskRewardRatio, b.valuation.riskRewardRatio);
    return dir === "desc" ? desc : -desc;
  }
  const av = getComparisonSortMetric(a, key);
  const bv = getComparisonSortMetric(b, key);
  if (av === bv) return 0;
  if (av === null) return 1;
  if (bv === null) return -1;
  return dir === "desc" ? bv - av : av - bv;
}

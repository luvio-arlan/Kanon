import {
  COMPARISON_METRICS,
  compareFinancialPeriods,
  type FinancialChange,
  type FinancialComparison,
  formatFinancialChange,
  type SecSnapshot,
} from "@kanon/core";

function metric(row: FinancialChange, signed = true) {
  const value = formatFinancialChange(row, signed);
  return row.reason ? `${value}（${row.reason}）` : value;
}

export function describeComparison(report: FinancialComparison) {
  const changes = report.rows.map((r) => `${COMPARISON_METRICS[r.key]} ${metric(r)}`);
  return [
    `${report.from} → ${report.to} · 区间测算`,
    `快照日期 ${report.fetchedAt.slice(0, 10)}`,
    report.finding,
    `${report.to} 区间变化 · ${changes.slice(0, 5).join("，")}。`,
    `${report.to} 区间变化 · ${changes.slice(5).join("，")}。`,
    report.nextCheck,
    "变化率以基期绝对值为分母，毛利率按表内精度计算基点差。",
  ].join("\n");
}

export function comparisonValues(report: FinancialComparison) {
  const values = report.rows.map((row) => {
    const unit = row.key === "grossMarginPct" ? "%" : row.key === "dilutedEps" ? " USD/股" : " USD";
    const value = (n: number | null) => (n == null ? "—" : `${n}${unit}`);
    return `${report.from} ${COMPARISON_METRICS[row.key]} ${value(row.from)} → ${report.to} ${COMPARISON_METRICS[row.key]} ${value(row.to)}${row.derived ? "（含推算）" : ""}`;
  });
  return [
    `${report.from}（${report.fromEnd ?? "截止日缺失"}）→ ${report.to}（${report.toEnd ?? "截止日缺失"}）`,
    ...values,
  ].join("\n");
}

export function periodComparison(sec: SecSnapshot | null, from: string, to: string) {
  const result = sec && compareFinancialPeriods(sec, from, to);
  if (!result)
    return `无法比较，需提供可比的两个年度或两个季度，区分 FY 财季和 CY 自然季度，基期在前。可用财年: ${sec?.annuals.map((a) => a.fiscalYear).join("、") || "无"}。可用季度: ${sec?.quarterlies.map((q) => q.periodLabel).join("、") || "无"}。`;
  const fields = [
    ["revenue", "revenueDeltaPct"],
    ["grossMarginPct", "grossMarginDeltaBps"],
    ["freeCashFlow", "fcfDeltaPct"],
    ["dilutedEps", "epsDeltaPct"],
  ] as const;
  const summary = fields
    .map(([key, name]) => {
      const row = result.rows.find((r) => r.key === key);
      return `${name}=${row ? metric(row, false) : "—"}`;
    })
    .join(", ");
  return [summary, describeComparison(result), comparisonValues(result)].join("\n");
}

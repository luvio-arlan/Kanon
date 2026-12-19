import { formatPct, relativeChangePct, type SecAnnualFinancial } from "@kanon/core";
import { compareSecPeriodsTool } from "../deterministic-tools";
export function periodComparison(
  annuals: SecAnnualFinancial[],
  from: string,
  to: string,
  display = false,
) {
  const result = compareSecPeriodsTool(annuals, from, to);
  if (!result) return `无法比较；可用财年: ${annuals.map((a) => a.fiscalYear).join(", ") || "无"}`;
  const a = annuals.find((row) => row.fiscalYear === from);
  const b = annuals.find((row) => row.fiscalYear === to);
  if (!a || !b) return "缺少财年";
  const metric = (value: number | null, key: keyof SecAnnualFinancial, unit = "%") => {
    if (value !== null)
      return unit === "%" ? formatPct(value, Number.isInteger(value) ? 0 : 1) : `${value}bps`;
    const missing = [a, b].filter((row) => row[key] == null).map((row) => row.fiscalYear);
    return missing.length ? `—（缺少 ${missing.join("、")}）` : "—（基期为零）";
  };
  const drivers = [
    ["经营现金流", "operatingCashFlow"],
    ["净利润", "netIncome"],
    ["存货", "inventory"],
    ["应收账款", "accountsReceivable"],
  ] as const;
  const detail = drivers.map(([label, key]) => {
    const delta = relativeChangePct(a[key], b[key]);
    return `${label} ${delta != null && delta > 0 ? "+" : ""}${metric(delta, key)}`;
  });
  const income = relativeChangePct(a.netIncome, b.netIncome);
  const cash = relativeChangePct(a.operatingCashFlow, b.operatingCashFlow);
  const divergence =
    income != null && cash != null && Math.sign(income) * Math.sign(cash) < 0
      ? "净利润与经营现金流变动方向相反。请核对营运资本变动与非现金损益。"
      : "";
  const metrics = display
    ? ["营收 ", "毛利率 ", "自由现金流 ", "稀释 EPS "]
    : ["revenueDeltaPct=", "grossMarginDeltaBps=", "fcfDeltaPct=", "epsDeltaPct="];
  const summary = [
    metric(result.revenueDeltaPct, "revenue"),
    metric(result.grossMarginDeltaBps, "grossMarginPct", "bps"),
    metric(result.fcfDeltaPct, "freeCashFlow"),
    metric(result.epsDeltaPct, "dilutedEps"),
  ]
    .map((value, index) => `${metrics[index]}${value}`)
    .join(display ? "，" : ", ");
  return `${from} → ${to} · 区间测算（变化率以基期绝对值为分母）
${summary}。
${detail.join("，")}。${divergence}`;
}

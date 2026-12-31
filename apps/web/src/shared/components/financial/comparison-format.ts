import {
  COMPARISON_METRICS,
  type FinancialChange,
  type FinancialComparison,
  formatFinancialChange,
  formatPct,
} from "@kanon/core";
import { formatMoney } from "@kanon/ui/format-money";

const SOURCES = {
  "sec-edgar-live": "SEC EDGAR",
  "manual-verified": "手工录入",
  "cached-seed": "样例快照",
};

export function formatFinancialMoney(value: number | null): string {
  if (value === null) return "—";
  const abs = Math.abs(value);
  if (abs >= 1e9) return formatMoney(value, "USD", { scale: "B", maximumFractionDigits: 1 });
  if (abs >= 1e6) return formatMoney(value, "USD", { scale: "M", maximumFractionDigits: 0 });
  return formatMoney(value, "USD", { maximumFractionDigits: 0 });
}

export function formatPeriodValue(row: FinancialChange, field: "from" | "to", full = false) {
  const n = row[field];
  if (n == null) return "—";
  if (row.key === "grossMarginPct")
    return formatPct(n, full ? Math.max(1, n.toString().split(".")[1]?.length ?? 0) : 1);
  if (full) return `${n} USD${row.key === "dilutedEps" ? "/股" : ""}`;
  return row.key === "dilutedEps" ? formatMoney(n, "USD") : formatFinancialMoney(n);
}

export function sourceLine(report: FinancialComparison) {
  const date = new Date(report.fetchedAt);
  const at = Number.isFinite(date.getTime())
    ? `${date.toISOString().slice(0, 16).replace("T", " ")} UTC`
    : report.fetchedAt;
  const fx =
    report.reportingCurrency !== "USD"
      ? `${report.reportingCurrency} → USD × ${report.fxToUsd ?? "—"}`
      : "USD";
  const adr = report.adrRatio && report.adrRatio !== 1 ? ` · ADR ${report.adrRatio}:1` : "";
  return `${SOURCES[report.source]} · ${at} · ${fx}${adr}`;
}

export const COMPARISON_METHOD =
  "变化率以基期绝对值为分母。毛利率按两期表内精度计算基点差。资本开支按流出绝对额列示。";

export function comparisonText(ticker: string, report: FinancialComparison) {
  const { from, to, fromEnd, toEnd } = report;
  const lines = report.rows.map((row) =>
    [
      COMPARISON_METRICS[row.key],
      formatPeriodValue(row, "from", true),
      formatPeriodValue(row, "to", true),
      row.reason ? `—（${row.reason}）` : formatFinancialChange(row),
      row.derived ? "含推算值" : "",
    ].join("\t"),
  );
  return [
    `${ticker} · ${from} → ${to}`,
    sourceLine(report),
    `指标\t${from}（${fromEnd ?? "截止日缺失"}）\t${to}（${toEnd ?? "截止日缺失"}）\t变动\t口径`,
    ...lines,
    COMPARISON_METHOD,
    report.finding,
    report.nextCheck,
  ].join("\n");
}

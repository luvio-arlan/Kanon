import { z } from "zod";
import type {
  SecAnnualFinancial,
  SecQuarterlyFinancial,
  SecSnapshot,
} from "../../schemas/v4-extensions";
import { SecSourceSchema } from "../../schemas/v4-extensions";
import { formatPct } from "../display/display-format";
import { relativeChangePct } from "../valuation-scenarios";
import { financialPeriodPair } from "./financial-periods";

export const COMPARISON_METRICS = {
  revenue: "营收",
  grossMarginPct: "毛利率",
  operatingIncome: "营业利润",
  netIncome: "净利润",
  operatingCashFlow: "经营现金流",
  capex: "资本开支",
  freeCashFlow: "自由现金流",
  dilutedEps: "稀释 EPS",
  accountsReceivable: "应收账款",
  inventory: "存货",
} as const;

const metricSchema = z.enum(Object.keys(COMPARISON_METRICS) as (keyof typeof COMPARISON_METRICS)[]);
const comparisonRowSchema = z.object({
  key: metricSchema,
  from: z.number().nullable(),
  to: z.number().nullable(),
  delta: z.number().nullable(),
  reason: z.string().nullable(),
  derived: z.boolean(),
});
export const FinancialComparisonSchema = SecSourceSchema.extend({
  from: z.string(),
  to: z.string(),
  fromEnd: z.string().optional(),
  toEnd: z.string().optional(),
  reportingCurrency: z.string(),
  rows: z.array(comparisonRowSchema).max(metricSchema.options.length),
  finding: z.string(),
  nextCheck: z.string(),
});
export type FinancialComparison = z.infer<typeof FinancialComparisonSchema>;
export type FinancialChange = z.infer<typeof comparisonRowSchema>;
type Key = FinancialChange["key"];
type Pair = NonNullable<ReturnType<typeof financialPeriodPair>>;

export function financialValue(row: SecAnnualFinancial | SecQuarterlyFinancial, key: Key) {
  const value: number | null | undefined =
    key === "inventory" || key === "accountsReceivable"
      ? "fiscalYear" in row
        ? row[key]
        : null
      : row[key];
  if (value == null || !Number.isFinite(value)) return null;
  return key === "capex" ? Math.abs(value) : value;
}

export function financialDelta(key: Key, from: number | null, to: number | null) {
  if (from == null || to == null) return null;
  if (key === "grossMarginPct") return Math.round((to - from) * 100);
  return relativeChangePct(from, to);
}

function compareRow({ start, end }: Pair, key: Key): FinancialChange {
  const from = financialValue(start.row, key);
  const to = financialValue(end.row, key);
  const delta = financialDelta(key, from, to);
  const missing = [from === null ? start.label : null, to === null ? end.label : null].filter(
    Boolean,
  );
  const derived = [start.row, end.row].some(
    (r) => "periodLabel" in r && r.derivedMetrics?.includes(key),
  );
  return {
    key,
    from,
    to,
    delta,
    derived,
    reason: missing.length ? `缺少 ${missing.join("、")}` : delta === null ? "基期为零" : null,
  };
}

export function formatFinancialChange(row: Pick<FinancialChange, "key" | "delta">, signed = true) {
  const v = row.delta;
  if (v === null) return "—";
  if (row.key === "grossMarginPct") return `${signed && v > 0 ? "+" : ""}${v}bps`;
  return formatPct(v, Number.isInteger(v) ? 0 : 1, { signed });
}

function direction(row: FinancialChange | undefined) {
  if (!row || row.from == null || row.to == null) return null;
  return Math.sign(row.to - row.from);
}

function changeHighlights(rows: FinancialChange[], keys: Key[]) {
  const items = keys.flatMap((key) => {
    const row = rows.find((r) => r.key === key);
    if (!row || row.delta === null) return [];
    return [`${COMPARISON_METRICS[key]} ${formatFinancialChange(row)}`];
  });
  return items.length ? `${items.join("，")}。` : "";
}
function receivablesOutpaceRevenue(ar?: FinancialChange, revenue?: FinancialChange) {
  return (
    ar?.delta != null &&
    revenue?.delta != null &&
    (ar.from ?? 0) > 0 &&
    (revenue.from ?? 0) > 0 &&
    ar.delta > Math.max(0, revenue.delta)
  );
}

function cashFlowGap(rows: FinancialChange[], { start, end }: Pair) {
  const needed = rows.filter((r) => r.key === "netIncome" || r.key === "operatingCashFlow");
  const missing = (field: "from" | "to") =>
    needed
      .filter((r) => r[field] === null)
      .map((r) => COMPARISON_METRICS[r.key])
      .join("、");
  const from = missing("from");
  const to = missing("to");
  if (!from && !to) return "";
  const where =
    from === to
      ? `两期均缺少${from}`
      : [from && `${start.label} 缺少${from}`, to && `${end.label} 缺少${to}`]
          .filter(Boolean)
          .join("，");
  const statements = needed
    .filter((r) => r.from === null || r.to === null)
    .map((r) => (r.key === "netIncome" ? "利润表" : "现金流量表"));
  const note = statements.includes("现金流量表") ? "，自由现金流不能代替经营现金流" : "";
  return `${where}，暂无法判断利润与经营现金流是否背离。请核对${statements.join("和")}${note}。`;
}

function explainChanges(rows: FinancialChange[], pair: Pair) {
  const get = (key: Key) => rows.find((r) => r.key === key);
  const ni = direction(get("netIncome"));
  const ocf = direction(get("operatingCashFlow"));
  if (ni != null && ocf != null && ni * ocf < 0)
    return {
      finding: `净利润与经营现金流变动方向相反。${changeHighlights(rows, ["netIncome", "operatingCashFlow"])}`,
      nextCheck: "核对营运资本变动与非现金损益，区分回款时点与持续变化。",
    };
  const revenue = get("revenue");
  const ar = get("accountsReceivable");
  const gap = cashFlowGap(rows, pair);
  if (receivablesOutpaceRevenue(ar, revenue))
    return {
      finding: `应收账款增速高于营收。${changeHighlights(rows, ["accountsReceivable", "revenue"])}`,
      nextCheck: `对照账龄、信用政策和期后回款，核对是否受季节性影响。${gap}`,
    };
  if (gap)
    return {
      finding:
        changeHighlights(rows, ["revenue", "grossMarginPct", "netIncome"]) ||
        "缺少可比的营收、毛利率与净利润数据。",
      nextCheck: gap,
    };
  return {
    finding:
      (ni === ocf && ni !== 0
        ? "净利润与经营现金流同向变动。"
        : "净利润与经营现金流没有反向变动。") +
      changeHighlights(rows, ["netIncome", "operatingCashFlow"]),
    nextCheck: "对照应收、存货与资本开支，核对利润转化为现金的过程。",
  };
}

export type ComparisonSource = Pick<
  SecSnapshot,
  | "source"
  | "fetchedAt"
  | "ticker"
  | "reportingCurrency"
  | "fxToUsd"
  | "adrRatio"
  | "quarterlySource"
  | "annuals"
  | "quarterlies"
>;

export function compareFinancialPeriods(
  sec: ComparisonSource,
  from: string,
  to: string,
): FinancialComparison | null {
  const pair = financialPeriodPair(sec, from, to);
  if (!pair) return null;
  const { start, end } = pair;
  const rows = metricSchema.options
    .filter((key) => !start.q || (key !== "accountsReceivable" && key !== "inventory"))
    .map((key) => compareRow(pair, key));
  const {
    source,
    fetchedAt,
    reportingCurrency = "USD",
    fxToUsd,
    adrRatio,
  } = start.q ? (sec.quarterlySource ?? sec) : sec;
  return {
    from: start.label,
    to: end.label,
    fromEnd: start.end,
    toEnd: end.end,
    source,
    fetchedAt,
    reportingCurrency,
    fxToUsd,
    adrRatio,
    rows,
    ...explainChanges(rows, pair),
  };
}

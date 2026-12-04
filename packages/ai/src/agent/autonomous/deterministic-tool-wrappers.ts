import type { MultiStageFcffInput, SecAnnualFinancial } from "@kanon/core";
import { tool } from "ai";
import { z } from "zod";
import {
  compareSecPeriodsTool,
  evaluateKpiRuleTool,
  runValuationWhatIfTool,
} from "../deterministic-tools";
import type { AutonomousIcContext } from "../ic-context-packets";
import { formatExtendedIntelPacket } from "./evidence-packets";

export type PushTrace = (
  toolName: string,
  label: string,
  finding: string,
  citation: string,
  durationMs: number,
  factual?: boolean,
) => string;

const scenarioOverrides = z
  .object({
    waccPct: z.number().positive(),
    initialRevenueGrowthPct: z.number(),
    terminalGrowthPct: z.number(),
    initialEbitMarginPct: z.number(),
    terminalEbitMarginPct: z.number(),
    highGrowthYears: z.number().int().min(1).max(10),
    fadeYears: z.number().int().min(0).max(10),
    salesToCapitalRatio: z.number().positive(),
  })
  .partial();
const assumptions = scenarioOverrides.extend({
  baseRevenueB: z.number().positive().optional(),
  basicSharesM: z.number().positive().optional(),
  cashAndStInvestmentsB: z.number().nonnegative().optional(),
  totalDebtB: z.number().nonnegative().optional(),
});
type Assumptions = z.infer<typeof assumptions>;
type ScenarioOverrides = z.infer<typeof scenarioOverrides>;

function scaled(value: number | null | undefined, divisor: number) {
  return value == null ? undefined : value / divisor;
}

function marginProxy(latest: SecAnnualFinancial | undefined) {
  const profit = latest?.operatingIncome;
  return profit != null && latest?.revenue != null && latest.revenue > 0
    ? (profit / latest.revenue) * 100
    : undefined;
}

function valuationBase(
  latest: SecAnnualFinancial | undefined,
  base: Assumptions,
  price: number,
): MultiStageFcffInput | string {
  const baseRevenueB = base.baseRevenueB ?? scaled(latest?.revenue, 1e9);
  const basicSharesM =
    base.basicSharesM ?? scaled(latest?.sharesOutstanding ?? latest?.dilutedShares, 1e6);
  if (!(baseRevenueB && baseRevenueB > 0 && basicSharesM && basicSharesM > 0))
    return "估值不可用：缺少正值营收或股数。";
  const cashAndStInvestmentsB = base.cashAndStInvestmentsB ?? scaled(latest?.cashAndEquiv, 1e9);
  const totalDebtB = base.totalDebtB ?? scaled(latest?.totalDebt, 1e9);
  if (cashAndStInvestmentsB == null || totalDebtB == null) return "估值不可用：缺少现金或债务。";
  const margin = base.initialEbitMarginPct ?? marginProxy(latest);
  if (margin == null) return "估值不可用：缺少利润率假设。";
  return {
    highGrowthYears: 5,
    fadeYears: 5,
    initialRevenueGrowthPct: 5,
    terminalGrowthPct: 2,
    waccPct: 9,
    effectiveTaxRatePct: 21,
    salesToCapitalRatio: 2,
    terminalRonicPct: 12,
    terminalEbitMarginPct: margin,
    ...base,
    initialEbitMarginPct: margin,
    baseRevenueB,
    basicSharesM,
    cashAndStInvestmentsB,
    totalDebtB,
    assumedSharePrice: price,
  };
}

function whatIf(
  latest: SecAnnualFinancial | undefined,
  base: Assumptions,
  overrides: ScenarioOverrides,
  price: number,
) {
  const input = valuationBase(latest, base, price);
  if (typeof input === "string") return input;
  try {
    const result = runValuationWhatIfTool(input, overrides);
    return `baseline.fairValuePerShare=$${result.baseline.fairValuePerShare}; scenario.fairValuePerShare=$${result.scenario.fairValuePerShare}; deltaPerShare=$${result.deltaPerShare}; deltaPct=${result.deltaPct}%\n基期: ${latest?.fiscalYear ?? "自定义"}; 模型输入: ${JSON.stringify(input)}; 自定义基期参数: ${JSON.stringify(base)}; 情景变更: ${JSON.stringify(overrides)}`;
  } catch (error) {
    return `估值不可用：${error instanceof Error ? error.message : "无效假设"}`;
  }
}

function periodComparison(annuals: SecAnnualFinancial[], from: string, to: string) {
  const result = compareSecPeriodsTool(annuals, from, to);
  if (!result) return `无法比较；可用财年: ${annuals.map((a) => a.fiscalYear).join(", ") || "无"}`;
  const metric = (n: number | null, unit: string) => (n == null ? "—" : `${n}${unit}`);
  return `${from} → ${to}: revenueDeltaPct=${metric(result.revenueDeltaPct, "%")}, grossMarginDeltaBps=${metric(result.grossMarginDeltaBps, "bps")}, fcfDeltaPct=${metric(result.fcfDeltaPct, "%")}, epsDeltaPct=${metric(result.epsDeltaPct, "%")}`;
}

function kpiPeriod(annual: SecAnnualFinancial) {
  const period: Record<string, number> = {};
  for (const key of [
    "revenue",
    "grossProfit",
    "grossMarginPct",
    "netIncome",
    "operatingCashFlow",
    "capex",
    "freeCashFlow",
    "dilutedEps",
  ] as const) {
    const value = annual[key];
    if (value != null) period[key] = value;
  }
  return period;
}

type RecordFinding = (
  name: string,
  label: string,
  source: string,
  run: () => string,
  factual?: boolean,
) => string;

function buildKpiTool(annuals: SecAnnualFinancial[], record: RecordFinding) {
  return tool({
    description: "在按时间排序的 SEC 财报或指定的假设序列上验证 KPI 表达式。",
    inputSchema: z.object({
      expression: z.string().min(3),
      consecutivePeriods: z.number().int().min(1).max(10).optional(),
      customSeries: z.array(z.record(z.string(), z.number().finite())).optional(),
    }),
    execute: async ({ expression, consecutivePeriods = 1, customSeries }) =>
      record(
        "evaluate_kpi_rule",
        "KPI 连续期验证",
        customSeries ? "自定义情景" : "SEC XBRL",
        () => {
          const result = evaluateKpiRuleTool({
            expression,
            consecutivePeriods,
            periodSeries: customSeries ?? annuals.map(kpiPeriod),
          });
          return JSON.stringify({ ...result, requiredPeriods: consecutivePeriods });
        },
        !customSeries,
      ),
  });
}

function traceRecorder(ticker: string, push: PushTrace) {
  return (name: string, label: string, source: string, run: () => string, factual = true) => {
    const start = performance.now();
    const finding = run();
    return push(
      `agent_${name}`,
      label,
      factual ? finding : `[假设情景·非财报基数] ${finding}`,
      `${ticker} · ${source}`,
      Math.max(1, Math.round(performance.now() - start)),
      factual,
    );
  };
}
function hasSecBaseOverride(base: Assumptions | undefined) {
  return [
    base?.baseRevenueB,
    base?.basicSharesM,
    base?.cashAndStInvestmentsB,
    base?.totalDebtB,
  ].some((v) => v !== undefined);
}

export function buildDeterministicTools(ctx: AutonomousIcContext, push: PushTrace) {
  const annuals = [...(ctx.secSnapshot?.annuals ?? [])].sort((a, b) =>
    a.fiscalYear.localeCompare(b.fiscalYear, "en", { numeric: true }),
  );
  const record = traceRecorder(ctx.thesis.ticker, push);
  return {
    run_valuation_what_if: tool({
      description:
        "对 SEC 基数和明确给出的假设运行 FCFF 估值；现金/营收/债务单位十亿，股数百万。仅在有依据时补充基数。",
      inputSchema: z.object({
        base: assumptions.optional(),
        overrides: scenarioOverrides.optional(),
      }),
      execute: async ({ base, overrides }) =>
        record(
          "valuation_what_if",
          "估值情景对照",
          "FCFF 情景模型",
          () => whatIf(annuals.at(-1), base ?? {}, overrides ?? {}, ctx.thesis.currentPrice),
          !hasSecBaseOverride(base),
        ),
    }),
    compare_sec_periods: tool({
      description: "比较两个指定 SEC 财年的营收、毛利率、FCF 和 EPS。",
      inputSchema: z.object({ fromFiscalYear: z.string().min(2), toFiscalYear: z.string().min(2) }),
      execute: async ({ fromFiscalYear, toFiscalYear }) =>
        record("compare_sec_periods", "年度财报对比", "SEC XBRL", () =>
          periodComparison(annuals, fromFiscalYear, toFiscalYear),
        ),
    }),
    evaluate_kpi_rule: buildKpiTool(annuals, record),
    inspect_intel_and_forecasts: tool({
      description: "查阅红线、分部、PIT 重述、概率预测和 FTS 证据。",
      inputSchema: z.object({}),
      execute: async () =>
        record(
          "inspect_intel_and_forecasts",
          "核查结构化证据",
          "情报与预测",
          () => formatExtendedIntelPacket(ctx) || "暂无扩展证据。",
        ),
    }),
  };
}

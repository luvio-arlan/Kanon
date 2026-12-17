import type {
  MultiStageFcffInput,
  SecAnnualFinancial,
  SecSnapshot,
  ThesisDetail,
} from "@kanon/core";
import { z } from "zod";
import { formatExtendedIntelPacket } from "../autonomous/evidence-packets";
import {
  compareSecPeriodsTool,
  evaluateKpiRuleTool,
  runValuationWhatIfTool,
} from "../deterministic-tools";
import { defineResearchTool, type ResearchContext } from "./research-tool";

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

function hasSecBaseOverride(base: Assumptions | undefined) {
  return [
    base?.baseRevenueB,
    base?.basicSharesM,
    base?.cashAndStInvestmentsB,
    base?.totalDebtB,
  ].some((v) => v !== undefined);
}

function sortedAnnuals(ctx: Pick<ResearchContext, "secSnapshot">) {
  return [...(ctx.secSnapshot?.annuals ?? [])].sort((a, b) =>
    a.fiscalYear.localeCompare(b.fiscalYear, "en", { numeric: true }),
  );
}

const round1 = (n: number) => Math.round(n * 10) / 10;

export function marginWhatIf(thesis: ThesisDetail, sec: SecSnapshot | null, deltaPts: number) {
  const input = valuationBase(sortedAnnuals({ secSnapshot: sec }).at(-1), {}, thesis.currentPrice);
  if (typeof input === "string") return input;
  const marginPct = round1(input.initialEbitMarginPct);
  const scenarioMarginPct = round1(marginPct + deltaPts);
  try {
    const result = runValuationWhatIfTool(input, {
      initialEbitMarginPct: scenarioMarginPct,
      terminalEbitMarginPct: scenarioMarginPct,
    });
    return {
      marginPct,
      scenarioMarginPct,
      baselineValue: result.baseline.fairValuePerShare,
      scenarioValue: result.scenario.fairValuePerShare,
      deltaPct: result.deltaPct,
    };
  } catch (error) {
    return error instanceof Error ? error.message : "无效假设";
  }
}

function cite(ctx: ResearchContext, source: string) {
  return `${ctx.thesis.ticker} · ${source}`;
}

export const MODEL_TOOLS = [
  defineResearchTool({
    name: "run_valuation_what_if",
    traceName: "agent_valuation_what_if",
    label: "估值情景对照",
    description:
      "对 SEC 基数和明确给出的假设运行 FCFF 估值；现金/营收/债务单位十亿，股数百万。仅在有依据时补充基数。",
    input: z.object({ base: assumptions.optional(), overrides: scenarioOverrides.optional() }),
    run: (ctx, { base, overrides }) => ({
      finding: whatIf(
        sortedAnnuals(ctx).at(-1),
        base ?? {},
        overrides ?? {},
        ctx.thesis.currentPrice,
      ),
      citation: cite(ctx, "FCFF 情景模型"),
      factual: !hasSecBaseOverride(base),
    }),
  }),
  defineResearchTool({
    name: "compare_sec_periods",
    label: "年度财报对比",
    description: "比较两个指定 SEC 财年的营收、毛利率、FCF 和 EPS。",
    input: z.object({ fromFiscalYear: z.string().min(2), toFiscalYear: z.string().min(2) }),
    run: (ctx, { fromFiscalYear, toFiscalYear }) => ({
      finding: periodComparison(sortedAnnuals(ctx), fromFiscalYear, toFiscalYear),
      citation: cite(ctx, "SEC XBRL"),
    }),
  }),
  defineResearchTool({
    name: "evaluate_kpi_rule",
    label: "KPI 连续期验证",
    description: "在按时间排序的 SEC 财报或指定的假设序列上验证 KPI 表达式。",
    input: z.object({
      expression: z.string().min(3),
      consecutivePeriods: z.number().int().min(1).max(10).optional(),
      customSeries: z.array(z.record(z.string(), z.number().finite())).optional(),
    }),
    run: (ctx, { expression, consecutivePeriods = 1, customSeries }) => {
      const result = evaluateKpiRuleTool({
        expression,
        consecutivePeriods,
        periodSeries: customSeries ?? sortedAnnuals(ctx).map(kpiPeriod),
      });
      return {
        finding: JSON.stringify({ ...result, requiredPeriods: consecutivePeriods }),
        citation: cite(ctx, customSeries ? "自定义情景" : "SEC XBRL"),
        factual: !customSeries,
      };
    },
  }),
  defineResearchTool({
    name: "inspect_intel_and_forecasts",
    label: "核查结构化证据",
    description: "查阅红线、分部、PIT 重述、概率预测和 FTS 证据。",
    input: z.object({}),
    run: (ctx) => ({
      finding: formatExtendedIntelPacket(ctx) || "暂无扩展证据。",
      citation: cite(ctx, "情报与预测"),
    }),
  }),
];

import {
  LIVE_MODEL_FORMULA_VERSION,
  type LiveModelDriverInputs,
  type LiveModelDriverInputsInput,
  LiveModelDriverInputsSchema,
  type LiveModelScenarioDrivers,
} from "../../contracts/model/model-contracts";
import type { SecAnnualFinancial } from "../../schemas/research";
import { roundTo } from "../valuation-scenarios";
import { calculateMultiStageFcffDcf } from "./fcff-dcf";
import { isFinancialOrReitSector } from "./live-model-sector";
import { extractHonestSecBase } from "./sec-model-base";

export { isFinancialOrReitSector };

import { calculateWacc } from "./wacc";

export interface ComputeLiveModelInput {
  ticker?: string;
  companyName?: string;
  sectorTag: string;
  currency?: string;
  currentPrice: number;
  horizonYears?: number;
  annuals: readonly SecAnnualFinancial[];
  drivers: LiveModelDriverInputsInput;
}
type Base = Extract<
  NonNullable<ReturnType<typeof extractHonestSecBase>>,
  { balanceSheetComplete: true }
> & { currency: string };
const formulaVersion = LIVE_MODEL_FORMULA_VERSION;

function scenario(d: LiveModelDriverInputs, direction: number): LiveModelScenarioDrivers {
  const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));
  const margin = d.terminalEbitMarginPct ?? d.initialEbitMarginPct;
  return {
    probability: direction === 0 ? 0.5 : 0.25,
    initialRevenueGrowthPct: clamp(d.initialRevenueGrowthPct + direction * 4, -40, 100),
    terminalGrowthPct: d.terminalGrowthPct,
    initialEbitMarginPct: clamp(d.initialEbitMarginPct + direction * 3, -40, 85),
    terminalEbitMarginPct: clamp(margin + direction * 3, -40, 85),
    waccPct:
      direction === 0
        ? d.waccPct
        : clamp(d.waccPct - direction * 0.5, Math.max(2, d.terminalGrowthPct + 0.61), 30),
    owner: "",
    note: "",
    updatedAt: "",
  };
}

function resolveScenarios(d: LiveModelDriverInputs) {
  const shared = scenario(d, 0);
  const base = {
    ...shared,
    ...d.scenarios?.base,
    initialRevenueGrowthPct: shared.initialRevenueGrowthPct,
    terminalGrowthPct: shared.terminalGrowthPct,
    initialEbitMarginPct: shared.initialEbitMarginPct,
    terminalEbitMarginPct: shared.terminalEbitMarginPct,
    waccPct: shared.waccPct,
  };
  return {
    bear: d.scenarios?.bear ?? scenario(d, -1),
    base,
    bull: d.scenarios?.bull ?? scenario(d, 1),
  };
}

export function deriveDefaultLiveDrivers({
  annuals,
  currentPrice,
  priceAsOf,
}: Pick<ComputeLiveModelInput, "annuals" | "currentPrice"> & {
  priceAsOf?: string;
}): LiveModelDriverInputs {
  const base = extractHonestSecBase(annuals);
  const latest = annuals.at(-1);
  const rawMargin =
    latest?.operatingIncome != null && latest.revenue != null && latest.revenue > 0
      ? (latest.operatingIncome / latest.revenue) * 100
      : null;
  const initialEbitMarginPct =
    rawMargin !== null && Number.isFinite(rawMargin) && rawMargin >= 5 && rawMargin <= 65
      ? roundTo(rawMargin, 1)
      : 25;
  const waccPct =
    base?.balanceSheetComplete && Number.isFinite(currentPrice) && currentPrice > 0
      ? calculateWacc({
          riskFreeRatePct: 4.25,
          equityRiskPremiumPct: 5,
          beta: 1.05,
          preTaxCostOfDebtPct: 5.5,
          marginalTaxRatePct: 21,
          // @kanon-marketcap-ok: market-value weighting for WACC
          marketCapB: Math.max(1, (base.sharesM * currentPrice) / 1000),
          totalDebtB: base.debtB,
        }).waccPct
      : 9;
  const drivers = LiveModelDriverInputsSchema.parse({
    initialRevenueGrowthPct: 12,
    initialEbitMarginPct,
    waccPct,
    priceAsOf,
  });
  return { ...drivers, scenarios: resolveScenarios(drivers) };
}

function runScenarios(
  base: Base,
  drivers: LiveModelDriverInputs,
  currentPrice: number,
  horizonYears: number,
) {
  const shared = {
    baseRevenueB: base.revB,
    basicSharesM: base.sharesM,
    totalDebtB: base.debtB,
    cashAndStInvestmentsB: base.cashB,
    assumedSharePrice: currentPrice,
    highGrowthYears: drivers.highGrowthYears,
    fadeYears: drivers.fadeYears,
    effectiveTaxRatePct: drivers.effectiveTaxRatePct,
    salesToCapitalRatio: drivers.salesToCapitalRatio,
    terminalRonicPct: drivers.terminalRonicPct,
    riskFreeRatePct: drivers.riskFreeRatePct,
    midYearConvention: drivers.midYearConvention,
  };
  const netDebtB = roundTo(base.debtB - base.cashB, 2);
  const run = (s: LiveModelScenarioDrivers) => {
    const dcf = calculateMultiStageFcffDcf({ ...shared, ...s });
    const multiple = dcf.fairValuePerShare / currentPrice;
    return {
      drivers: s,
      dcf,
      fairValuePerShare: dcf.fairValuePerShare,
      probability: s.probability,
      upsidePct: roundTo((multiple - 1) * 100, 2),
      cagrPct: roundTo((multiple ** (1 / horizonYears) - 1) * 100, 2),
      netDebtB,
    };
  };
  const s = resolveScenarios(drivers);
  return { bear: run(s.bear), base: run(s.base), bull: run(s.bull) };
}

function readyModel(
  base: Base,
  drivers: LiveModelDriverInputs,
  currentPrice: number,
  horizonYears: number,
) {
  const scenarios = runScenarios(base, drivers, currentPrice, horizonYears);
  const weightedTargetPrice = roundTo(
    Object.values(scenarios).reduce(
      (sum, item) => sum + item.probability * item.fairValuePerShare,
      0,
    ),
    2,
  );
  const downside = currentPrice - scenarios.bear.fairValuePerShare;
  const upside = scenarios.base.fairValuePerShare - currentPrice;
  const riskRewardRatio = upside <= 0 ? 0 : downside <= 0 ? null : roundTo(upside / downside, 2);
  return {
    status: "ready" as const,
    formulaVersion,
    priceAsOf: drivers.priceAsOf,
    currency: base.currency,
    currentPrice,
    horizonYears,
    base,
    drivers,
    baseDcf: scenarios.base.dcf,
    scenarios,
    weightedTargetPrice,
    weightedUpsidePct: roundTo((weightedTargetPrice / currentPrice - 1) * 100, 2),
    riskRewardRatio,
    isAsymmetricFloor: downside <= 0,
  };
}

export type LiveModelReadyResult = ReturnType<typeof readyModel>;
export type LiveModelResult = ReturnType<typeof computeLiveModel>;

export function computeLiveModel(input: ComputeLiveModelInput) {
  const stamp = input.drivers?.priceAsOf;
  const priceAsOf = typeof stamp === "string" && stamp.trim() ? stamp.trim() : "unavailable";
  const common = { formulaVersion, priceAsOf };
  if (isFinancialOrReitSector(input.sectorTag))
    return {
      ...common,
      status: "template_inapplicable" as const,
      sectorTag: input.sectorTag,
      reason:
        "当前模板不适用（金融/REIT）：银行、保险、券商与 REIT 标的资本结构不同于非金融企业，标准 FCFF 折现模型不输出目标价，请改用 P/B-ROE、内含价值或 FFO/AFFO 框架。",
    };
  const sec = extractHonestSecBase(input.annuals);
  if (!sec)
    return {
      ...common,
      status: "missing_base" as const,
      reason: "缺少 SEC 营收或稀释股本基数，请先同步财报。",
    };
  const currency = input.currency ?? "USD";
  if (!sec.balanceSheetComplete)
    return {
      ...common,
      status: "missing_balance_sheet" as const,
      base: { ...sec, currency },
      reason: "缺少现金或有息负债基数，拒绝将净负债静默置零；请补全资产负债表数据后再计算。",
    };
  const parsed = LiveModelDriverInputsSchema.safeParse(input.drivers);
  if (!parsed.success)
    return { ...common, status: "invalid_inputs" as const, reason: parsed.error.message };
  const horizon = input.horizonYears ?? 5;
  if (![input.currentPrice, horizon].every((n) => Number.isFinite(n) && n > 0))
    return {
      ...common,
      status: "invalid_inputs" as const,
      reason: "Price and horizon must be positive finite numbers",
    };
  return readyModel({ ...sec, currency }, parsed.data, input.currentPrice, horizon);
}

import {
  calculateMultiStageFcffDcf,
  calculateWacc,
  extractHonestSecBase,
  runValuationMonteCarlo,
  type SecAnnualFinancial,
  solveMauboussinImpliedCap,
} from "@kanon/core";
import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import type { ImplicitAssumptions } from "../components/drivers/valuation-band-strip";
import {
  apiListModelVersions,
  apiSaveModelVersion,
  type SavedModelVersion,
} from "./model-versions-api";

export interface CoreModelInputs {
  wacc: number;
  growth: number;
  margin: number;
  stc: number;
}

type SecModelBase = Extract<
  ReturnType<typeof extractHonestSecBase>,
  { balanceSheetComplete: true }
>;

function runDcfForBase(
  vals: CoreModelInputs,
  implicit: ImplicitAssumptions,
  base: SecModelBase,
  price: number,
  safeWacc: number,
) {
  return calculateMultiStageFcffDcf({
    baseRevenueB: base.revB,
    highGrowthYears: 5,
    fadeYears: 5,
    initialRevenueGrowthPct: vals.growth,
    terminalGrowthPct: implicit.terminalGrowthPct,
    initialEbitMarginPct: vals.margin,
    terminalEbitMarginPct: vals.margin,
    effectiveTaxRatePct: implicit.taxRatePct,
    salesToCapitalRatio: Math.max(0.4, vals.stc),
    terminalRonicPct: implicit.terminalRonicPct,
    waccPct: safeWacc,
    cashAndStInvestmentsB: base.cashB,
    totalDebtB: base.debtB,
    basicSharesM: base.sharesM,
    assumedSharePrice: price,
  });
}

function computeModels(
  vals: CoreModelInputs,
  implicit: ImplicitAssumptions,
  base: SecModelBase,
  price: number,
  years: number,
) {
  const safeWacc = Math.max(implicit.terminalGrowthPct + 0.6, Math.min(25, vals.wacc));
  const dcf = runDcfForBase(vals, implicit, base, price, safeWacc);
  const baseNopat = Math.max(
    0.05,
    (base.revB * (vals.margin / 100) * (1 - implicit.taxRatePct / 100) * 1000) / base.sharesM,
  );
  const cap = solveMauboussinImpliedCap({
    currentValue: price,
    baseNopat,
    growthRatePct: Math.max(0.5, vals.growth),
    ronicPct: implicit.capRonicPct,
    waccPct: safeWacc,
  });
  const mc = runValuationMonteCarlo({
    seed: 20261126,
    iterations: 2000,
    currentPrice: price,
    baseRevenueB: base.revB,
    dilutedSharesM: base.sharesM,
    netCashB: base.cashB - base.debtB,
    horizonYears: Math.max(3, years),
    taxRatePct: implicit.taxRatePct,
    discountRatePct: safeWacc,
    revenueCagrPct: { mean: vals.growth, stdDev: 4.5, min: -10, max: 45 },
    operatingMarginPct: { mean: vals.margin, stdDev: 3.5, min: 5, max: 60 },
    exitMultiple: { mean: implicit.exitMultiple, stdDev: 4, min: 8, max: 35 },
  });
  return { dcf, cap, mc, waccApplied: safeWacc };
}

function resolveDefaultWacc(base: SecModelBase | null, currentPrice: number): number {
  if (!base) return 9;
  return calculateWacc({
    riskFreeRatePct: 4.25,
    equityRiskPremiumPct: 5.0,
    beta: 1.05,
    preTaxCostOfDebtPct: 5.5,
    marginalTaxRatePct: 21,
    // @kanon-marketcap-ok: WACC capital structure market-cap weighting
    marketCapB: Math.max(1, (base.sharesM * currentPrice) / 1000),
    totalDebtB: base.debtB,
  }).waccPct;
}

const DEFAULT_IMPLICIT: ImplicitAssumptions = {
  terminalGrowthPct: 3.0,
  taxRatePct: 21,
  terminalRonicPct: 16,
  capRonicPct: 22,
  exitMultiple: 18,
};

interface HookParams {
  thesisId: string;
  ticker: string;
  currentPrice: number;
  horizonYears: number;
  secAnnuals: readonly SecAnnualFinancial[];
}

export function useInstitutionalModels(p: HookParams) {
  const base = useMemo(() => extractHonestSecBase(p.secAnnuals), [p.secAnnuals]);
  const [vals, setVals] = useState<CoreModelInputs>(() => ({
    wacc: resolveDefaultWacc(base?.balanceSheetComplete ? base : null, p.currentPrice),
    growth: 12,
    margin: 25,
    stc: 2,
  }));
  const [implicit, setImplicit] = useState<ImplicitAssumptions>(DEFAULT_IMPLICIT);
  const [saving, setSaving] = useState(false);
  const [versions, setVersions] = useState<SavedModelVersion[]>([]);
  const reload = useCallback(
    () => void apiListModelVersions(p.thesisId).then(setVersions),
    [p.thesisId],
  );
  useEffect(() => reload(), [reload]);

  const out = useMemo(
    () =>
      base?.balanceSheetComplete
        ? computeModels(vals, implicit, base, p.currentPrice, p.horizonYears)
        : null,
    [vals, implicit, base, p.currentPrice, p.horizonYears],
  );

  async function snapshot() {
    if (!base || !out) return;
    setSaving(true);
    const lineage = {
      ...base,
      price: p.currentPrice,
      priceDate: null,
      priceSource: "valuation-draft",
      priceDateSource: "unavailable",
      horizonYears: p.horizonYears,
    };
    const ok = await apiSaveModelVersion(p.thesisId, {
      label: `${p.ticker} DCF ${out.waccApplied}% WACC`,
      modelKind: "fcff_dcf",
      inputs: { ...vals, ...implicit, waccApplied: out.waccApplied, lineage },
      outputs: { fairValuePerShare: out.dcf.fairValuePerShare, mcP50: out.mc.p50 },
    });
    setSaving(false);
    if (!ok) return void toast.error("模型快照保存失败");
    toast.success(`已归档快照（公允价 $${out.dcf.fairValuePerShare.toFixed(1)}）`);
    reload();
  }
  return { base, vals, setVals, implicit, setImplicit, saving, versions, out, snapshot };
}

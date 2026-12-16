import {
  calculateWacc,
  extractHonestSecBase,
  type LiveModelDriverInputs,
  LiveModelDriverInputsSchema,
  type LiveModelReadyResult,
  runValuationMonteCarlo,
  type SecAnnualFinancial,
  solveMauboussinImpliedCap,
} from "@kanon/core";
import { z } from "zod";
import type { SavedModelVersion } from "./model-versions-api";

const LiveModelLocalDraftSchema = z.strictObject({
  drivers: LiveModelDriverInputsSchema,
  activeVersionId: z.string().nullable(),
  activeVersionNum: z.number().int().positive().nullable(),
  reopenedServerFairValue: z.number().nullable(),
  hasUnsavedDraft: z.boolean(),
});

export type LiveModelLocalDraft = z.infer<typeof LiveModelLocalDraftSchema>;

const key = (thesisId: string) => `kanon-draft:${thesisId}:live-model`;

export function clearLiveModelDraft(thesisId: string) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(key(thesisId));
  } catch (err) {
    void err;
  }
}

export function readLiveModelDraft(thesisId: string): LiveModelLocalDraft | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(key(thesisId));
    if (!raw) return null;
    const parsed = LiveModelLocalDraftSchema.safeParse(JSON.parse(raw));
    if (parsed.success) return parsed.data;
    clearLiveModelDraft(thesisId);
  } catch (err) {
    void err;
    return null;
  }
  return null;
}

export function writeLiveModelDraft(thesisId: string, draft: LiveModelLocalDraft): boolean {
  if (typeof window === "undefined") return false;
  try {
    window.localStorage.setItem(key(thesisId), JSON.stringify(draft));
    return true;
  } catch (err) {
    void err;
    return false;
  }
}

export function resolveDefaultWacc(
  annuals: readonly SecAnnualFinancial[],
  currentPrice: number,
): number {
  const base = extractHonestSecBase(annuals);
  if (!base?.balanceSheetComplete || !Number.isFinite(currentPrice) || currentPrice <= 0) return 9;
  return calculateWacc({
    riskFreeRatePct: 4.25,
    equityRiskPremiumPct: 5,
    beta: 1.05,
    preTaxCostOfDebtPct: 5.5,
    marginalTaxRatePct: 21,
    // @kanon-marketcap-ok: WACC capital structure market-cap weighting
    marketCapB: Math.max(1, (base.sharesM * currentPrice) / 1000),
    totalDebtB: base.debtB,
  }).waccPct;
}

export function extractLiveInputsFromVersion(
  version: SavedModelVersion,
): LiveModelDriverInputs | null {
  const parsed = LiveModelDriverInputsSchema.safeParse(
    version.inputs?.liveInputs ?? (version.modelKind === "live_model" ? version.inputs : undefined),
  );
  return parsed.success ? parsed.data : null;
}

export function stampDriverProvenance(drivers: LiveModelDriverInputs): LiveModelDriverInputs {
  return {
    ...drivers,
    assumptionMeta: {
      ...drivers.assumptionMeta,
      model: {
        owner: "",
        note: "",
        ...drivers.assumptionMeta.model,
        updatedAt: new Date().toISOString(),
      },
    },
  };
}

export function computeValuationBandMetrics({
  base,
  drivers: d,
  currentPrice,
  horizonYears,
}: LiveModelReadyResult) {
  const baseNopat = Math.max(
    0.05,
    (base.revB * (d.initialEbitMarginPct / 100) * (1 - d.effectiveTaxRatePct / 100) * 1000) /
      base.sharesM,
  );
  const cap = solveMauboussinImpliedCap({
    currentValue: currentPrice,
    baseNopat,
    growthRatePct: Math.max(0.5, d.initialRevenueGrowthPct),
    ronicPct: d.capRonicPct,
    waccPct: d.waccPct,
  });
  const mc = runValuationMonteCarlo({
    seed: 20261126,
    iterations: 2000,
    currentPrice,
    baseRevenueB: base.revB,
    dilutedSharesM: base.sharesM,
    netCashB: base.cashB - base.debtB,
    horizonYears: Math.max(3, horizonYears),
    taxRatePct: d.effectiveTaxRatePct,
    discountRatePct: d.waccPct,
    salesToCapitalRatio: d.salesToCapitalRatio,
    revenueCagrPct: { mean: d.initialRevenueGrowthPct, stdDev: 4.5, min: -10, max: 45 },
    operatingMarginPct: { mean: d.initialEbitMarginPct, stdDev: 3.5, min: 5, max: 60 },
    exitMultiple: { mean: d.exitMultiple, stdDev: 4, min: 8, max: 35 },
  });
  return { cap, mc };
}

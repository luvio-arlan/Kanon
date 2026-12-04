import { z } from "zod";
import { normalizeCanonicalTicker, TickerSymbolSchema } from "../../schemas/research";
import { CurrencyCodeSchema, inferCurrencyFromTicker } from "../intel/primitives";

const n = z.number().finite(),
  label = z.string().nullable();
export const RebalanceLegInputSchema = z
  .object({
    ticker: TickerSymbolSchema,
    side: z.enum(["trim", "add"]),
    deltaWeightPct: n.positive().max(100).optional(),
    amountBase: n.positive().max(1e12).optional(),
    sectorTag: z.string().trim().min(1).optional(),
    tradeCurrency: CurrencyCodeSchema.optional(),
  })
  .refine(
    (v) => (v.deltaWeightPct === undefined) !== (v.amountBase === undefined),
    "请仅填写权重变化或基础币种金额之一。",
  )
  .transform((v) => {
    const inferred = v.tradeCurrency ?? inferCurrencyFromTicker(v.ticker);
    return {
      ...v,
      ...(inferred ? { tradeCurrency: inferred } : {}),
      ticker: normalizeCanonicalTicker(v.ticker),
    };
  });
export const RebalancePreviewRequestSchema = z.object({
  accountId: z.string().min(1).nullish(),
  trades: z.array(RebalanceLegInputSchema).min(1).max(20),
});
const weights = { beforeWeightPct: n, afterWeightPct: n, deltaWeightPct: n };
export const RebalancePreviewResponseSchema = z.object({
  persisted: z.literal(false),
  basis: z.enum(["ledger", "thesis_weights", "empty"]),
  accountId: label,
  baseCurrency: CurrencyCodeSchema,
  totalNav: n,
  zeroLeverageOk: z.boolean(),
  shortSellBlocked: z.boolean(),
  warnings: z.array(z.string()),
  cashBuffer: z.object({ beforePct: n, afterPct: n, deltaPct: n, beforeAmount: n, afterAmount: n }),
  singleName: z.object({
    beforeMaxTicker: label,
    beforeMaxWeightPct: n,
    afterMaxTicker: label,
    afterMaxWeightPct: n,
    beforeHhi: n,
    afterHhi: n,
    rows: z.array(
      z.object({
        ticker: z.string(),
        sectorTag: z.string(),
        tradeCurrency: CurrencyCodeSchema,
        ...weights,
      }),
    ),
  }),
  sectorConcentration: z.object({
    topSectorBefore: label,
    topWeightBeforePct: n,
    topSectorAfter: label,
    topWeightAfterPct: n,
    rows: z.array(z.object({ sectorTag: z.string(), ...weights })),
  }),
  fxExposure: z.object({
    nonBaseBeforePct: n,
    nonBaseAfterPct: n,
    deltaNonBasePct: n,
    rows: z.array(z.object({ currency: CurrencyCodeSchema, ...weights })),
  }),
  riskDelta: z.object({
    status: z.enum(["ready", "omitted"]),
    navCoveragePct: n,
    reason: label,
    beforeVolPct: n.nullable(),
    afterVolPct: n.nullable(),
    deltaVolPct: n.nullable(),
    rows: z.array(
      z.object({
        ticker: z.string(),
        beforeWeightPct: n,
        afterWeightPct: n,
        beforeMcrPct: n,
        afterMcrPct: n,
        deltaMcrPct: n,
        beforePcrPct: n,
        afterPcrPct: n,
        deltaPcrPct: n,
      }),
    ),
  }),
});

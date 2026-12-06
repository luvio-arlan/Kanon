import { z } from "zod";
import { normalizeCanonicalTicker, TickerSymbolSchema } from "../../schemas/research";
import { CurrencyCodeSchema, FxSourceSchema } from "../intel/primitives";

const MAX_IBKR_AMOUNT = 1e12;
const MAX_IBKR_FX = 1e6;
const accountId = z.string().trim().min(1);
const ticker = TickerSymbolSchema.transform(normalizeCanonicalTicker);
const position = z.object({
  ticker,
  shares: z.number().finite().min(-MAX_IBKR_AMOUNT).max(MAX_IBKR_AMOUNT),
});
const report = {
  accountId,
  format: z.enum(["auto", "xml", "csv"]).optional(),
  payload: z.string().min(1).max(2_000_000),
  expectedEndingCash: z.number().finite().min(-MAX_IBKR_AMOUNT).max(MAX_IBKR_AMOUNT).optional(),
  expectedPositions: z.array(position).max(2_000).optional(),
};
export const IbkrImportRequestSchema = z.discriminatedUnion("op", [
  z.object({ ...report, op: z.literal("preview") }),
  z.object({
    ...report,
    op: z.literal("commit"),
    noLeverageConfirmed: z.boolean(),
    requireReconciled: z.boolean().default(false),
  }),
  z.object({
    op: z.literal("reverse_batch"),
    accountId,
    importBatchId: accountId,
    note: z.string().trim().max(500).optional(),
  }),
]);
export const IbkrParsedTxSchema = z.object({
  ticker,
  action: z.enum(["buy", "sell", "deposit", "withdraw", "dividend"]),
  quantity: z.number().finite().positive().max(MAX_IBKR_AMOUNT),
  price: z.number().finite().positive().max(MAX_IBKR_AMOUNT),
  fees: z.number().finite().nonnegative().max(MAX_IBKR_AMOUNT),
  tradeDate: z.iso.date(),
  tradeCurrency: CurrencyCodeSchema,
  fxToBase: z.number().finite().positive().max(MAX_IBKR_FX).nullable(),
  externalRef: z.string().min(1),
});
const discrepancy = z.object({
  kind: z.enum(["cash", "position", "fee", "replay", "fx", "missing_benchmark"]),
  ticker: z.string().optional(),
  expected: z.number().nullish(),
  actual: z.number().nullish(),
  message: z.string(),
});
export const IbkrReconciliationReportSchema = z.object({
  reconciled: z.boolean(),
  replayOk: z.boolean(),
  discrepancies: z.array(discrepancy),
  newTrades: z.array(IbkrParsedTxSchema.extend({ fxSource: FxSourceSchema.nullable() })),
  duplicateRefs: z.array(z.string()),
  missingFxTrades: z.array(z.string()),
});
export const IbkrImportPreviewResponseSchema = z.object({
  reconciliation: IbkrReconciliationReportSchema,
});
export const IbkrImportCommitResponseSchema = IbkrImportPreviewResponseSchema.extend({
  importBatchId: z.string(),
  inserted: z.number().int(),
  cashBalance: z.number(),
});
export const IbkrReverseBatchResponseSchema = z.object({
  importBatchId: z.string(),
  reversed: z.number().int(),
  cashBalance: z.number(),
});

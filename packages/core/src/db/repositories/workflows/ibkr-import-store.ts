import { and, eq, inArray } from "drizzle-orm";
import type { IbkrImportRequestSchema } from "../../../contracts/analytics/ibkr-contracts";
import { CurrencyCodeSchema } from "../../../contracts/intel/primitives";
import { todayIsoUtc } from "../../../contracts/workflow-contracts";
import { parseIbkrFlexReport, reconcileIbkrImport } from "../../../math/performance";
import { filterActiveReplayTxs } from "../../../math/performance/ledger-replay";
import type { KanonDb } from "../../bootstrap";
import { runInTransaction } from "../../client";
import { transactionsTable } from "../../schema";
import { isTickerRestricted } from "../enterprise/ic-and-compliance-store";
import { toReplayTxInput } from "../portfolio/analytics-context-store";
import { loadFxRatesHistory } from "../portfolio/fx-rates-reader";
import {
  loadSplitsByTickers,
  replayAndCommitAccountTransaction,
} from "../portfolio/ledger-replay-store";
import { loadTenantAccountAndTransactions } from "../portfolio/performance-inputs-store";
import {
  assertValidLedgerNumbers,
  LedgerPolicyError,
  lockAccountForUpdate,
} from "./ledger-fifo-helpers";

type Request = ReturnType<typeof IbkrImportRequestSchema.parse>;
type ParsedFlex = ReturnType<typeof parseIbkrFlexReport>;
type Params<O extends Request["op"]> = Omit<Extract<Request, { op: O }>, "op"> & {
  userId: string;
  parsedReport?: ParsedFlex;
};
type Row = typeof transactionsTable.$inferInsert;
async function loadPreview(tx: KanonDb, p: Params<"preview">) {
  const parsed = p.parsedReport ?? parseIbkrFlexReport(p.payload, p.format);
  const { account, transactions } = await loadTenantAccountAndTransactions(
    tx,
    p.userId,
    p.accountId,
  );
  if (!account) throw new LedgerPolicyError("ACCOUNT_NOT_FOUND", "Account not found", 404);
  const base = CurrencyCodeSchema.safeParse(account.baseCurrency);
  if (!base.success || account.ledgerInconsistent)
    throw new LedgerPolicyError("CURRENCY_UNCONFIRMED", "Confirm account currency", 409);
  const existingTransactions = transactions.map(toReplayTxInput);
  const tickers = [...existingTransactions, ...parsed.trades].map((t) => t.ticker);
  const currencies = [base.data, ...parsed.trades.map((t) => t.tradeCurrency)];
  const firstDate = parsed.trades.map((t) => t.tradeDate).sort()[0];
  const splitsByTicker = await loadSplitsByTickers(tx, tickers);
  const fxRatesByCurrency = await loadFxRatesHistory(tx, currencies, firstDate);
  const reconciliation = reconcileIbkrImport({
    ...p,
    parsed,
    existingTransactions,
    splitsByTicker,
    fxRatesByCurrency,
    baseCurrency: base.data,
    asOfDate: todayIsoUtc(),
    existingExternalRefs: filterActiveReplayTxs(transactions).flatMap((t) =>
      t.externalRef ? [t.externalRef] : [],
    ),
  });
  const lastCreatedAt = transactions.reduce((ms, t) => Math.max(ms, t.createdAt.getTime()), 0);
  return { reconciliation, lastCreatedAt };
}
export async function previewIbkrFlexImport(tx: KanonDb, p: Params<"preview">) {
  const { reconciliation } = await loadPreview(tx, p);
  return { reconciliation };
}
type Report = Awaited<ReturnType<typeof previewIbkrFlexImport>>["reconciliation"];
function assertCommittable(report: Report, required: boolean) {
  if (report.missingFxTrades.length)
    throw new LedgerPolicyError("FX_UNAVAILABLE", "Missing FX rate", 409);
  if (required && !report.reconciled)
    throw new LedgerPolicyError("RECONCILIATION_UNBALANCED", "Report did not reconcile", 409);
  if (!report.replayOk)
    throw new LedgerPolicyError(
      "REPLAY_FAILED",
      report.discrepancies.find((d) => d.kind === "replay")?.message ?? "Ledger replay failed",
    );
}
async function insertBatch(tx: KanonDb, rows: Row[]) {
  for (let i = 0; i < rows.length; i += 500)
    await tx.insert(transactionsTable).values(rows.slice(i, i + 500));
}
async function checkRestrictions(tx: KanonDb, orgId: string | null, report: Report) {
  if (!orgId) return;
  const buys = new Set(report.newTrades.filter((t) => t.action === "buy").map((t) => t.ticker));
  for (const t of buys)
    if (await isTickerRestricted(tx, orgId, t))
      throw new LedgerPolicyError("RESTRICTED_TICKER", `Restricted: ${t}`, 403);
}
export function commitIbkrFlexImport(db: KanonDb, p: Params<"commit">) {
  return runInTransaction(db, async (tx) => {
    const acct = await lockAccountForUpdate(tx, p.accountId, p.userId);
    if (!p.noLeverageConfirmed && !acct.acknowledged)
      throw new LedgerPolicyError("NO_LEVERAGE_REQUIRED", "Confirm zero leverage");
    const { reconciliation, lastCreatedAt } = await loadPreview(tx, p);
    assertCommittable(reconciliation, p.requireReconciled);
    await checkRestrictions(tx, acct.orgId, reconciliation);
    const importBatchId = `ibkr_batch_${crypto.randomUUID()}`,
      enteredAt = new Date();
    const start = Math.max(enteredAt.getTime(), lastCreatedAt + 1);
    const rows = reconciliation.newTrades.map((t, i) => {
      assertValidLedgerNumbers({ ...p, ...t, fxToBase: t.fxToBase ?? undefined }, t.fees);
      return {
        ...t,
        id: `tx_${crypto.randomUUID()}`,
        accountId: p.accountId,
        userId: p.userId,
        importBatchId,
        enteredAt,
        createdAt: new Date(start + i),
        noLeverageConfirmed: true,
      };
    });
    await insertBatch(tx, rows);
    const { cashBalance } = rows.length
      ? await replayAndCommitAccountTransaction(tx, { ...p, asOfDate: todayIsoUtc() })
      : acct;
    return { reconciliation, importBatchId, cashBalance, inserted: rows.length };
  });
}
async function clearExternalRefsBatch(
  tx: KanonDb,
  accountId: string,
  userId: string,
  ids: readonly string[],
) {
  for (let i = 0; i < ids.length; i += 500) {
    await tx
      .update(transactionsTable)
      .set({ externalRef: null })
      .where(
        and(
          eq(transactionsTable.accountId, accountId),
          eq(transactionsTable.userId, userId),
          inArray(transactionsTable.id, ids.slice(i, i + 500)),
        ),
      );
  }
}
export function reverseIbkrImportBatch(db: KanonDb, p: Params<"reverse_batch">) {
  return runInTransaction(db, async (tx) => {
    await lockAccountForUpdate(tx, p.accountId, p.userId);
    const { transactions } = await loadTenantAccountAndTransactions(tx, p.userId, p.accountId);
    const owned = transactions.filter((t) => t.userId === p.userId);
    if (!owned.some((t) => t.importBatchId === p.importBatchId))
      throw new LedgerPolicyError("BATCH_NOT_FOUND", "Batch not found", 404);
    const active = filterActiveReplayTxs(owned).filter((t) => t.importBatchId === p.importBatchId);
    if (!active.length)
      throw new LedgerPolicyError("BATCH_ALREADY_REVERSED", "Batch already reversed", 409);
    const now = new Date();
    await insertBatch(
      tx,
      active.map((t) => ({
        ...t,
        id: `tx_rev_${crypto.randomUUID()}`,
        reversesTxId: t.id,
        createdAt: now,
        enteredAt: now,
        importBatchId: null,
        externalRef: null,
        realizedPnl: null,
        note: p.note ?? "Batch reversal",
      })),
    );
    await clearExternalRefsBatch(
      tx,
      p.accountId,
      p.userId,
      active.map((t) => t.id),
    );
    const { cashBalance } = await replayAndCommitAccountTransaction(tx, {
      ...p,
      asOfDate: todayIsoUtc(),
    });
    return { importBatchId: p.importBatchId, reversed: active.length, cashBalance };
  });
}

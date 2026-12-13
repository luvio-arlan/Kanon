import { expect, it } from "vitest";
import { DEFAULT_WORKSPACE_USER_ID as userId } from "../../../contracts/auth-contracts";
import { createMemoryKanonDb } from "../../client";
import {
  commitIbkrFlexImport,
  previewIbkrFlexImport,
  reverseIbkrImportBatch,
} from "./ibkr-import-store";
import {
  createPortfolioAccount,
  listPortfolioTransactions,
  recordPortfolioTransaction,
  reversePortfolioTransaction,
} from "./portfolio-ledger-store";

it("previews without mutation, deduplicates, and rolls back invalid batch reversals", async () => {
  const { db, close } = await createMemoryKanonDb();
  try {
    const { id: accountId } = await createPortfolioAccount(db, { userId, name: "Flex" });
    const p = {
      userId,
      accountId,
      payload:
        "Type,Amount,TradeDate,Currency,TransactionID\nDeposits/Withdrawals,100,20250102,USD,123",
      noLeverageConfirmed: true,
      requireReconciled: true,
      expectedEndingCash: 100,
    };
    expect((await previewIbkrFlexImport(db, p)).reconciliation.reconciled).toBe(true);
    expect(await listPortfolioTransactions(db, accountId)).toHaveLength(0);
    await expect(commitIbkrFlexImport(db, { ...p, expectedEndingCash: 101 })).rejects.toMatchObject(
      { code: "RECONCILIATION_UNBALANCED" },
    );
    const { importBatchId } = await commitIbkrFlexImport(db, p);
    expect((await commitIbkrFlexImport(db, p)).inserted).toBe(0);
    await recordPortfolioTransaction(db, {
      ...p,
      ticker: "ABC",
      action: "buy",
      quantity: 1,
      price: 5,
      tradeDate: "2025-01-03",
    });
    await expect(reverseIbkrImportBatch(db, { ...p, importBatchId })).rejects.toMatchObject({
      status: 400,
    });
    expect(await listPortfolioTransactions(db, accountId)).toHaveLength(2);
  } finally {
    await close();
  }
});

it("reverses a funded batch as one unit and rejects a second reversal", async () => {
  const { db, close } = await createMemoryKanonDb();
  try {
    const { id: accountId } = await createPortfolioAccount(db, { userId, name: "Flex" });
    const payload =
      '<FlexStatements><CashTransaction type="Deposits/Withdrawals" amount="100" currency="USD" dateTime="20250102"/><Trade symbol="ABC" buySell="BUY" quantity="1" price="20" currency="USD" tradeDate="20250102"/></FlexStatements>';
    const { importBatchId } = await commitIbkrFlexImport(db, {
      userId,
      accountId,
      payload,
      noLeverageConfirmed: true,
      requireReconciled: true,
      expectedEndingCash: 80,
    });
    const p = { userId, accountId, importBatchId };
    expect(await reverseIbkrImportBatch(db, p)).toMatchObject({ cashBalance: 0, reversed: 2 });
    const reversals = (await listPortfolioTransactions(db, accountId)).filter(
      (t) => t.reversesTxId,
    );
    expect(reversals).toHaveLength(2);
    expect(reversals.every((t) => t.importBatchId === null && t.externalRef === null)).toBe(true);
    await expect(reverseIbkrImportBatch(db, p)).rejects.toMatchObject({
      code: "BATCH_ALREADY_REVERSED",
    });
    await expect(
      reverseIbkrImportBatch(db, { ...p, importBatchId: "absent" }),
    ).rejects.toMatchObject({ code: "BATCH_NOT_FOUND" });
    const reimported = await commitIbkrFlexImport(db, {
      userId,
      accountId,
      payload,
      noLeverageConfirmed: true,
      requireReconciled: true,
      expectedEndingCash: 80,
    });
    expect(reimported).toMatchObject({
      inserted: 2,
      cashBalance: 80,
      reconciliation: { reconciled: true },
    });
  } finally {
    await close();
  }
});

it("releases a single reversed import reference for a corrected report", async () => {
  const { db, close } = await createMemoryKanonDb();
  try {
    const { id: accountId } = await createPortfolioAccount(db, { userId, name: "Flex" });
    const params = {
      userId,
      accountId,
      payload:
        "Type,Amount,TradeDate,Currency,TransactionID\nDeposits/Withdrawals,100,20250102,USD,123",
      noLeverageConfirmed: true,
      requireReconciled: true,
      expectedEndingCash: 100,
    };
    await commitIbkrFlexImport(db, params);
    const [row] = await listPortfolioTransactions(db, accountId);
    if (!row) throw new Error("Missing import");
    await reversePortfolioTransaction(db, { userId, accountId, transactionId: row.id });
    expect(await commitIbkrFlexImport(db, params)).toMatchObject({ inserted: 1, cashBalance: 100 });
  } finally {
    await close();
  }
});

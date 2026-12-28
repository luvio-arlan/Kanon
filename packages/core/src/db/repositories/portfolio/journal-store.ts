import crypto from "node:crypto";
import { and, asc, eq, sql } from "drizzle-orm";
import {
  buildTrialBalance,
  decimalToMicros,
  diffPostings,
  type GeneralLedgerAccount,
  microsToDecimal,
  negatePostings,
  type PostingLegs,
  postTransaction,
  type TrialBalance,
} from "../../../math/accounting/journal";
import type { KanonDb } from "../../bootstrap";
import {
  type JournalEntryKind,
  journalPostingsTable,
  portfolioAccountsTable,
  transactionsTable,
} from "../../schema";

type TransactionRow = typeof transactionsTable.$inferSelect;
type PostingRow = typeof journalPostingsTable.$inferInsert;
type AccountKey = { accountId: string; userId: string };

const INSERT_CHUNK = 500;
const NO_LEGS: PostingLegs = new Map();

const ownPostings = (key: AccountKey) =>
  and(
    eq(journalPostingsTable.accountId, key.accountId),
    eq(journalPostingsTable.userId, key.userId),
  );

async function loadBookedLegs(db: KanonDb, key: AccountKey) {
  const rows = await db
    .select({
      transactionId: journalPostingsTable.transactionId,
      ledgerAccount: journalPostingsTable.ledgerAccount,
      total: sql<string>`SUM(${journalPostingsTable.amount})::text`,
    })
    .from(journalPostingsTable)
    .where(ownPostings(key))
    .groupBy(journalPostingsTable.transactionId, journalPostingsTable.ledgerAccount);
  const booked = new Map<string, Map<GeneralLedgerAccount, bigint>>();
  for (const row of rows) {
    const legs = booked.get(row.transactionId) ?? new Map<GeneralLedgerAccount, bigint>();
    legs.set(row.ledgerAccount, decimalToMicros(row.total));
    booked.set(row.transactionId, legs);
  }
  return booked;
}

function targetLegs(row: TransactionRow, byId: ReadonlyMap<string, TransactionRow>): PostingLegs {
  if (!row.reversesTxId) return postTransaction(row);
  const original = byId.get(row.reversesTxId);
  return original ? negatePostings(postTransaction(original)) : NO_LEGS;
}

function toRows(row: TransactionRow, legs: PostingLegs, first: boolean, currency: string) {
  const entryId = `je_${crypto.randomUUID()}`;
  const entryKind: JournalEntryKind = !first
    ? "adjustment"
    : row.reversesTxId
      ? "reversal"
      : "original";
  return [...legs].map(
    ([ledgerAccount, amount]): PostingRow => ({
      id: `jp_${crypto.randomUUID()}`,
      entryId,
      userId: row.userId,
      accountId: row.accountId,
      transactionId: row.id,
      entryKind,
      ledgerAccount,
      ticker: row.ticker,
      amount: microsToDecimal(amount),
      currency,
      effectiveDate: row.tradeDate,
    }),
  );
}

export async function syncAccountJournal(tx: KanonDb, key: AccountKey): Promise<number> {
  const [account] = await tx
    .select({ baseCurrency: portfolioAccountsTable.baseCurrency })
    .from(portfolioAccountsTable)
    .where(
      and(
        eq(portfolioAccountsTable.id, key.accountId),
        eq(portfolioAccountsTable.userId, key.userId),
      ),
    )
    .limit(1);
  if (!account) return 0;
  const transactions = await tx
    .select()
    .from(transactionsTable)
    .where(
      and(eq(transactionsTable.accountId, key.accountId), eq(transactionsTable.userId, key.userId)),
    )
    .orderBy(asc(transactionsTable.createdAt), asc(transactionsTable.id));
  const booked = await loadBookedLegs(tx, key);
  const byId = new Map(transactions.map((row) => [row.id, row]));
  const rows = transactions.flatMap((row) => {
    const existing = booked.get(row.id);
    const delta = diffPostings(targetLegs(row, byId), existing ?? NO_LEGS);
    return toRows(row, delta, !existing, account.baseCurrency);
  });
  for (let i = 0; i < rows.length; i += INSERT_CHUNK) {
    await tx.insert(journalPostingsTable).values(rows.slice(i, i + INSERT_CHUNK));
  }
  return rows.length;
}

export async function getAccountTrialBalance(
  db: KanonDb,
  input: AccountKey & { cashBalance: number; positionsCost: number },
): Promise<TrialBalance> {
  const rows = await db
    .select({
      ledgerAccount: journalPostingsTable.ledgerAccount,
      total: sql<string>`SUM(${journalPostingsTable.amount})::text`,
      entries: sql<number>`COUNT(DISTINCT ${journalPostingsTable.entryId})::int`,
    })
    .from(journalPostingsTable)
    .where(ownPostings(input))
    .groupBy(journalPostingsTable.ledgerAccount);
  return buildTrialBalance({
    totals: new Map(rows.map((row) => [row.ledgerAccount, decimalToMicros(row.total)])),
    entryCount: Math.max(0, ...rows.map((row) => Number(row.entries))),
    cashBalance: input.cashBalance,
    positionsCost: input.positionsCost,
  });
}

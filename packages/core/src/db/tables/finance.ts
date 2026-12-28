import { sql } from "drizzle-orm";
import {
  check,
  index,
  numeric,
  pgPolicy,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import type { GeneralLedgerAccount } from "../../math/accounting/journal";
import { portfolioAccountsTable, transactionsTable } from "../schema-workflows";

export type JournalEntryKind = "original" | "adjustment" | "reversal";

const ownOrSys = sql`kanon_rls_is_system() OR kanon_rls_open() OR user_id = kanon_rls_uid()`;

export const journalPostingsTable = pgTable(
  "journal_postings",
  {
    id: text("id").primaryKey(),
    entryId: text("entry_id").notNull(),
    userId: text("user_id").notNull(),
    accountId: text("account_id")
      .notNull()
      .references(() => portfolioAccountsTable.id),
    transactionId: text("transaction_id")
      .notNull()
      .references(() => transactionsTable.id),
    entryKind: text("entry_kind").$type<JournalEntryKind>().notNull(),
    ledgerAccount: text("ledger_account").$type<GeneralLedgerAccount>().notNull(),
    ticker: text("ticker").notNull(),
    amount: numeric("amount", { precision: 24, scale: 6 }).notNull(),
    currency: text("currency").notNull(),
    effectiveDate: text("effective_date").notNull(),
    postedAt: timestamp("posted_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("idx_journal_postings_entry_account").on(t.entryId, t.ledgerAccount),
    index("idx_journal_postings_account_tx").on(t.accountId, t.transactionId),
    check(
      "journal_postings_kind_check",
      sql`${t.entryKind} IN ('original', 'adjustment', 'reversal')`,
    ),
    check(
      "journal_postings_account_check",
      sql`${t.ledgerAccount} IN ('cash', 'securities', 'capital', 'realized_pnl', 'dividend_income', 'fees')`,
    ),
    check("journal_postings_amount_check", sql`${t.amount} <> 0 AND ${t.amount} <> 'NaN'::numeric`),
    check("journal_postings_currency_check", sql`${t.currency} ~ '^[A-Z]{3}$'`),
    pgPolicy("kanon_rls_journal_postings_select", { for: "select", using: ownOrSys }),
    pgPolicy("kanon_rls_journal_postings_insert", { for: "insert", withCheck: ownOrSys }),
  ],
).enableRLS();

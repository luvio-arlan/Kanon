/**
 * Migration 0056 · Double-entry general ledger. Every portfolio transaction posts balanced legs in
 * the account's base currency as exact NUMERIC (debit positive, credit negative). Rows are append-only:
 * a back-dated trade that changes an earlier gain books an `adjustment` entry, a reversal books the
 * opposite legs. A deferred constraint trigger rejects any commit that leaves an entry unbalanced.
 * Existing transactions are backfilled once; CHECKs on `transactions` and `lots` are NOT VALID so they
 * bind new rows without rejecting history.
 */
const USER_PRED = "kanon_rls_is_system() OR kanon_rls_open() OR user_id = kanon_rls_uid()";

const LEDGER_ACCOUNT_LIST =
  "'cash', 'securities', 'capital', 'realized_pnl', 'dividend_income', 'fees'";

function addCheck(table: string, name: string, predicate: string): string {
  return `
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = '${name}') THEN
    ALTER TABLE ${table} ADD CONSTRAINT ${name} CHECK (${predicate}) NOT VALID;
  END IF;
END $$;`;
}

const finite = (column: string) => `${column} < 'Infinity'::double precision`;

const TABLE_SQL = `
CREATE TABLE IF NOT EXISTS journal_postings (
  id TEXT PRIMARY KEY,
  entry_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  account_id TEXT NOT NULL REFERENCES portfolio_accounts(id),
  transaction_id TEXT NOT NULL REFERENCES transactions(id),
  entry_kind TEXT NOT NULL,
  ledger_account TEXT NOT NULL,
  ticker TEXT NOT NULL,
  amount NUMERIC(24, 6) NOT NULL,
  currency TEXT NOT NULL,
  effective_date TEXT NOT NULL,
  posted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT journal_postings_kind_check CHECK (entry_kind IN ('original', 'adjustment', 'reversal')),
  CONSTRAINT journal_postings_account_check CHECK (ledger_account IN (${LEDGER_ACCOUNT_LIST})),
  CONSTRAINT journal_postings_amount_check CHECK (amount <> 0 AND amount <> 'NaN'::numeric),
  CONSTRAINT journal_postings_currency_check CHECK (currency ~ '^[A-Z]{3}$')
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_journal_postings_entry_account
  ON journal_postings (entry_id, ledger_account);
CREATE INDEX IF NOT EXISTS idx_journal_postings_account_tx
  ON journal_postings (account_id, transaction_id);
`;

export const KANON_JOURNAL_BACKFILL_SQL = `
WITH priced AS (
  SELECT
    t.id, t.user_id, t.account_id, t.ticker, t.action, t.trade_date, t.reverses_tx_id, a.base_currency,
    ROUND((t.quantity * t.price * COALESCE(t.fx_to_base, 1))::numeric, 6) AS gross,
    ROUND((t.fees * COALESCE(t.fx_to_base, 1))::numeric, 6) AS fees,
    ROUND(COALESCE(o.realized_pnl, t.realized_pnl, 0)::numeric, 6) AS gain,
    CASE WHEN t.reverses_tx_id IS NULL THEN 1 ELSE -1 END AS sign
  FROM transactions t
  JOIN portfolio_accounts a ON a.id = t.account_id
  LEFT JOIN transactions o ON o.id = t.reverses_tx_id
  WHERE a.base_currency ~ '^[A-Z]{3}$'
    AND NOT EXISTS (SELECT 1 FROM journal_postings j WHERE j.transaction_id = t.id)
), legs AS (
  SELECT p.*, l.ledger_account, l.amount * p.sign AS signed_amount
  FROM priced p
  CROSS JOIN LATERAL (VALUES
    ('cash', CASE p.action
      WHEN 'buy' THEN -(p.gross + p.fees)
      WHEN 'withdraw' THEN -(p.gross + p.fees)
      ELSE p.gross - p.fees END),
    ('securities', CASE p.action
      WHEN 'buy' THEN p.gross + p.fees
      WHEN 'sell' THEN p.gain - (p.gross - p.fees)
      ELSE 0 END),
    ('capital', CASE p.action WHEN 'deposit' THEN -p.gross WHEN 'withdraw' THEN p.gross ELSE 0 END),
    ('realized_pnl', CASE p.action WHEN 'sell' THEN -p.gain ELSE 0 END),
    ('dividend_income', CASE p.action WHEN 'dividend' THEN -p.gross ELSE 0 END),
    ('fees', CASE WHEN p.action IN ('deposit', 'withdraw', 'dividend') THEN p.fees ELSE 0 END)
  ) AS l(ledger_account, amount)
)
INSERT INTO journal_postings
  (id, entry_id, user_id, account_id, transaction_id, entry_kind, ledger_account, ticker, amount, currency, effective_date)
SELECT 'jp_open_' || id || '_' || ledger_account, 'je_open_' || id, user_id, account_id, id,
  CASE WHEN reverses_tx_id IS NULL THEN 'original' ELSE 'reversal' END,
  ledger_account, ticker, signed_amount, base_currency, trade_date
FROM legs
WHERE signed_amount <> 0
ON CONFLICT DO NOTHING;
`;

const GUARD_SQL = `
CREATE OR REPLACE FUNCTION kanon_assert_entry_balanced() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE difference NUMERIC;
BEGIN
  SELECT SUM(amount) INTO difference FROM journal_postings WHERE entry_id = NEW.entry_id;
  IF difference <> 0 THEN
    RAISE EXCEPTION 'journal entry % is unbalanced by %', NEW.entry_id, difference
      USING ERRCODE = 'check_violation';
  END IF;
  RETURN NULL;
END $$;
DROP TRIGGER IF EXISTS trg_journal_postings_balanced ON journal_postings;
CREATE CONSTRAINT TRIGGER trg_journal_postings_balanced
  AFTER INSERT ON journal_postings
  DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW EXECUTE FUNCTION kanon_assert_entry_balanced();
DROP TRIGGER IF EXISTS trg_journal_postings_immutable ON journal_postings;
CREATE TRIGGER trg_journal_postings_immutable
  BEFORE UPDATE OR DELETE ON journal_postings
  FOR EACH ROW EXECUTE FUNCTION kanon_prevent_immutable_mutation();
DROP TRIGGER IF EXISTS trg_journal_postings_no_truncate ON journal_postings;
CREATE TRIGGER trg_journal_postings_no_truncate
  BEFORE TRUNCATE ON journal_postings
  FOR EACH STATEMENT EXECUTE FUNCTION kanon_prevent_immutable_mutation();

ALTER TABLE journal_postings ENABLE ROW LEVEL SECURITY;
ALTER TABLE journal_postings FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS kanon_rls_journal_postings_select ON journal_postings;
DROP POLICY IF EXISTS kanon_rls_journal_postings_insert ON journal_postings;
CREATE POLICY kanon_rls_journal_postings_select ON journal_postings FOR SELECT USING (${USER_PRED});
CREATE POLICY kanon_rls_journal_postings_insert ON journal_postings FOR INSERT WITH CHECK (${USER_PRED});
`;

export const KANON_GENERAL_LEDGER_SQL = [
  TABLE_SQL,
  KANON_JOURNAL_BACKFILL_SQL,
  GUARD_SQL,
  addCheck(
    "transactions",
    "transactions_action_check",
    "action IN ('deposit', 'withdraw', 'buy', 'sell', 'dividend')",
  ),
  addCheck(
    "transactions",
    "transactions_amounts_check",
    `quantity > 0 AND ${finite("quantity")} AND price >= 0 AND ${finite("price")} AND fees >= 0 AND ${finite("fees")}`,
  ),
  addCheck(
    "transactions",
    "transactions_fx_check",
    `fx_to_base IS NULL OR (fx_to_base > 0 AND ${finite("fx_to_base")})`,
  ),
  addCheck(
    "transactions",
    "transactions_trade_date_check",
    "trade_date ~ '^[0-9]{4}-(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])$'",
  ),
  addCheck(
    "lots",
    "lots_amounts_check",
    `remaining_qty >= 0 AND ${finite("remaining_qty")} AND cost_basis_per_share >= 0 AND ${finite("cost_basis_per_share")}`,
  ),
].join("\n");

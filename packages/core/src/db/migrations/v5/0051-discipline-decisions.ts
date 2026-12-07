/**
 * Migration 0051 · WP3 discipline decision loop: `discipline_decisions` records the user's answer to a
 * discipline alert — 「已执行」 or 「忽略」 (reason required) — for later calibration of ignored rules.
 * Append-only: tenants may only SELECT / INSERT their own rows (no UPDATE / DELETE policy), and
 * `kanon_prevent_immutable_mutation()` rejects UPDATE / DELETE / TRUNCATE for every role, system included.
 */
const USER_PRED = "kanon_rls_is_system() OR kanon_rls_open() OR user_id = kanon_rls_uid()";

export const KANON_DISCIPLINE_DECISIONS_SQL = `
CREATE TABLE IF NOT EXISTS discipline_decisions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  inbox_item_id TEXT NOT NULL,
  rule_kind TEXT NOT NULL,
  thesis_id TEXT,
  ticker TEXT,
  alert_title TEXT NOT NULL,
  decision TEXT NOT NULL,
  reason TEXT NOT NULL DEFAULT '',
  price_at_decision DOUBLE PRECISION,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT discipline_decisions_decision_check CHECK (decision IN ('executed', 'dismissed')),
  CONSTRAINT discipline_decisions_reason_check CHECK (
    char_length(reason) <= 500 AND (decision <> 'dismissed' OR char_length(btrim(reason)) > 0)
  )
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_discipline_decisions_user_item
  ON discipline_decisions (user_id, inbox_item_id);
CREATE INDEX IF NOT EXISTS idx_discipline_decisions_user_created
  ON discipline_decisions (user_id, created_at);

DROP TRIGGER IF EXISTS trg_discipline_decisions_immutable ON discipline_decisions;
CREATE TRIGGER trg_discipline_decisions_immutable
  BEFORE UPDATE OR DELETE ON discipline_decisions
  FOR EACH ROW EXECUTE FUNCTION kanon_prevent_immutable_mutation();
DROP TRIGGER IF EXISTS trg_discipline_decisions_no_truncate ON discipline_decisions;
CREATE TRIGGER trg_discipline_decisions_no_truncate
  BEFORE TRUNCATE ON discipline_decisions
  FOR EACH STATEMENT EXECUTE FUNCTION kanon_prevent_immutable_mutation();

ALTER TABLE discipline_decisions ENABLE ROW LEVEL SECURITY;
ALTER TABLE discipline_decisions FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS kanon_rls_discipline_decisions_select ON discipline_decisions;
DROP POLICY IF EXISTS kanon_rls_discipline_decisions_insert ON discipline_decisions;
CREATE POLICY kanon_rls_discipline_decisions_select ON discipline_decisions FOR SELECT USING (${USER_PRED});
CREATE POLICY kanon_rls_discipline_decisions_insert ON discipline_decisions FOR INSERT WITH CHECK (${USER_PRED});
`;

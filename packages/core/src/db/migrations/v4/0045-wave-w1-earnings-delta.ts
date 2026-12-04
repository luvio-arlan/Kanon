/**
 * Migration 0045 · Wave W1-C Earnings Delta Change Order (`earnings_deltas`).
 * Expand-only table with multi-stage event uniqueness, sign idempotency index,
 * thesis-child FORCE RLS policies, and conditional NOBYPASSRLS role grants.
 */
export const KANON_WAVE_W1_EARNINGS_DELTA_SQL = `
CREATE TABLE IF NOT EXISTS earnings_deltas (
  id TEXT PRIMARY KEY,
  thesis_id TEXT NOT NULL REFERENCES theses(id) ON DELETE CASCADE,
  fiscal_year INTEGER NOT NULL CHECK (fiscal_year BETWEEN 1990 AND 2100),
  fiscal_period TEXT NOT NULL CHECK (fiscal_period IN ('Q1', 'Q2', 'Q3', 'Q4', 'FY')),
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'signed')),
  latest_stage TEXT NOT NULL DEFAULT 'press_release'
    CHECK (latest_stage IN ('press_release', 'filing_10q_10k', 'restatement')),
  pre_snapshot_json JSONB NOT NULL,
  revisions_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  comparisons_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  post_delta_json JSONB NOT NULL,
  verdict TEXT CHECK (verdict IS NULL OR verdict IN ('upgrade', 'downgrade', 'maintain', 'dissent')),
  rationale TEXT NOT NULL DEFAULT '',
  dissent_note TEXT NOT NULL DEFAULT '',
  signed_by TEXT,
  signed_at TIMESTAMPTZ,
  replay_hash TEXT,
  sign_history_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  formula_version TEXT NOT NULL DEFAULT 'earnings-delta/1',
  open_idempotency_key TEXT,
  sign_idempotency_key TEXT,
  created_by TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (status <> 'signed' OR (verdict IS NOT NULL AND signed_by IS NOT NULL AND signed_at IS NOT NULL AND replay_hash IS NOT NULL))
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_earnings_deltas_event
  ON earnings_deltas (thesis_id, fiscal_year, fiscal_period);

CREATE UNIQUE INDEX IF NOT EXISTS idx_earnings_deltas_sign_idemp
  ON earnings_deltas (thesis_id, sign_idempotency_key)
  WHERE sign_idempotency_key IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_earnings_deltas_thesis_updated
  ON earnings_deltas (thesis_id, updated_at DESC);

ALTER TABLE earnings_deltas ENABLE ROW LEVEL SECURITY;
ALTER TABLE earnings_deltas FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS kanon_rls_earnings_deltas_select ON earnings_deltas;
CREATE POLICY kanon_rls_earnings_deltas_select ON earnings_deltas
  FOR SELECT
  USING (kanon_rls_is_system() OR kanon_rls_open() OR kanon_thesis_readable(thesis_id));

DROP POLICY IF EXISTS kanon_rls_earnings_deltas_write ON earnings_deltas;
CREATE POLICY kanon_rls_earnings_deltas_write ON earnings_deltas
  FOR ALL
  USING (kanon_rls_is_system() OR kanon_rls_open() OR kanon_thesis_writable(thesis_id))
  WITH CHECK (kanon_rls_is_system() OR kanon_rls_open() OR kanon_thesis_writable(thesis_id));

DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'kanon_app') THEN
    GRANT SELECT, INSERT, UPDATE, DELETE ON earnings_deltas TO kanon_app;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'kanon_app_local') THEN
    GRANT SELECT, INSERT, UPDATE, DELETE ON earnings_deltas TO kanon_app_local;
  END IF;
END $$;
`;

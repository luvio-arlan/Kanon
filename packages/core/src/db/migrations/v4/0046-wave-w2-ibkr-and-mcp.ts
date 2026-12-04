const writable = `kanon_rls_is_system() OR kanon_rls_open() OR (user_id = kanon_rls_uid() AND kanon_thesis_writable(thesis_id))`;

export const KANON_WAVE_W2_IBKR_AND_MCP_SQL = `
ALTER TABLE transactions ADD COLUMN IF NOT EXISTS import_batch_id TEXT;
ALTER TABLE transactions ADD COLUMN IF NOT EXISTS entered_at TIMESTAMPTZ;
CREATE INDEX IF NOT EXISTS idx_transactions_account_batch ON transactions (account_id, import_batch_id) WHERE import_batch_id IS NOT NULL;
ALTER TABLE decision_snapshots ADD COLUMN IF NOT EXISTS decision_frozen_at TIMESTAMPTZ;
ALTER TABLE decision_snapshots ADD COLUMN IF NOT EXISTS is_backfilled BOOLEAN;

CREATE TABLE IF NOT EXISTS mcp_proposals (
  id TEXT PRIMARY KEY,
  thesis_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  ticker TEXT NOT NULL,
  base_snapshot_hash TEXT NOT NULL,
  idempotency_key TEXT NOT NULL,
  proposal_json JSONB NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_mcp_proposals_user_idempotency ON mcp_proposals (user_id, idempotency_key);
CREATE INDEX IF NOT EXISTS idx_mcp_proposals_thesis_created ON mcp_proposals (thesis_id, created_at);
ALTER TABLE mcp_proposals ENABLE ROW LEVEL SECURITY;
ALTER TABLE mcp_proposals FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS kanon_rls_mcp_proposals_select ON mcp_proposals;
CREATE POLICY kanon_rls_mcp_proposals_select ON mcp_proposals FOR SELECT USING (
  kanon_rls_is_system() OR kanon_rls_open() OR kanon_thesis_readable(thesis_id)
);
DROP POLICY IF EXISTS kanon_rls_mcp_proposals_insert ON mcp_proposals;
CREATE POLICY kanon_rls_mcp_proposals_insert ON mcp_proposals FOR INSERT WITH CHECK (${writable});
DROP POLICY IF EXISTS kanon_rls_mcp_proposals_update ON mcp_proposals;
CREATE POLICY kanon_rls_mcp_proposals_update ON mcp_proposals FOR UPDATE USING (${writable}) WITH CHECK (${writable});
DROP POLICY IF EXISTS kanon_rls_mcp_proposals_delete ON mcp_proposals;
CREATE POLICY kanon_rls_mcp_proposals_delete ON mcp_proposals FOR DELETE USING (${writable});

DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'kanon_app') THEN
    GRANT SELECT, INSERT, UPDATE, DELETE ON mcp_proposals TO kanon_app;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'kanon_app_local') THEN
    GRANT SELECT, INSERT, UPDATE, DELETE ON mcp_proposals TO kanon_app_local;
  END IF;
END $$;
`;

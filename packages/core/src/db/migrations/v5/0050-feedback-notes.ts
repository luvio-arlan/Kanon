/**
 * Migration 0050 · WP2 friction log: `feedback_notes` holds one in-app note per row with the
 * auto-captured context (route, thesis, step, build, viewport). Tenants read and write only
 * their own rows; the weekly `pnpm feedback:export` reads every open row in system context.
 */
const USER_PRED = "kanon_rls_is_system() OR kanon_rls_open() OR user_id = kanon_rls_uid()";

export const KANON_FEEDBACK_NOTES_SQL = `
CREATE TABLE IF NOT EXISTS feedback_notes (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  route TEXT NOT NULL,
  context_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  body TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'open',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT feedback_notes_status_check CHECK (status IN ('open', 'fixed', 'wontfix')),
  CONSTRAINT feedback_notes_body_check CHECK (octet_length(body) BETWEEN 1 AND 4096)
);
CREATE INDEX IF NOT EXISTS idx_feedback_notes_status_created ON feedback_notes (status, created_at);
CREATE INDEX IF NOT EXISTS idx_feedback_notes_user_created ON feedback_notes (user_id, created_at);

ALTER TABLE feedback_notes ENABLE ROW LEVEL SECURITY;
ALTER TABLE feedback_notes FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS kanon_rls_feedback_notes_select ON feedback_notes;
DROP POLICY IF EXISTS kanon_rls_feedback_notes_write ON feedback_notes;
CREATE POLICY kanon_rls_feedback_notes_select ON feedback_notes FOR SELECT USING (${USER_PRED});
CREATE POLICY kanon_rls_feedback_notes_write ON feedback_notes FOR ALL USING (${USER_PRED}) WITH CHECK (${USER_PRED});
`;

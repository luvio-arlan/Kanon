/**
 * Migration 0053 · Usage counters: one row per user, UTC day, kind (`view` route template or
 * `action` command id) and name, incremented in place. No content, only counts — the weekly
 * `pnpm feedback:export` reads them in system context to find features nobody uses.
 */
const USER_PRED = "kanon_rls_is_system() OR kanon_rls_open() OR user_id = kanon_rls_uid()";

export const KANON_USAGE_COUNTERS_SQL = `
CREATE TABLE IF NOT EXISTS usage_counters (
  user_id TEXT NOT NULL,
  day TEXT NOT NULL,
  kind TEXT NOT NULL,
  name TEXT NOT NULL,
  count INTEGER NOT NULL DEFAULT 0,
  last_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (user_id, day, kind, name),
  CONSTRAINT usage_counters_kind_check CHECK (kind IN ('view', 'action')),
  CONSTRAINT usage_counters_count_check CHECK (count >= 0)
);
CREATE INDEX IF NOT EXISTS idx_usage_counters_day ON usage_counters (day);

ALTER TABLE usage_counters ENABLE ROW LEVEL SECURITY;
ALTER TABLE usage_counters FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS kanon_rls_usage_counters_select ON usage_counters;
DROP POLICY IF EXISTS kanon_rls_usage_counters_write ON usage_counters;
CREATE POLICY kanon_rls_usage_counters_select ON usage_counters FOR SELECT USING (${USER_PRED});
CREATE POLICY kanon_rls_usage_counters_write ON usage_counters FOR ALL USING (${USER_PRED}) WITH CHECK (${USER_PRED});
`;

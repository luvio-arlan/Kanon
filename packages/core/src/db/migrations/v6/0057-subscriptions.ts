/**
 * Migration 0057 · Subscriptions: which plan a user or an organization is on, and for how long.
 * Members can read their own and their organization's rows; only system context can write them, so
 * no tenant request can raise its own limits. A change ends the current row and adds a new one, so the history stays.
 */
const READ_PRED =
  "kanon_rls_is_system() OR kanon_rls_open() OR user_id = kanon_rls_uid() OR (org_id IS NOT NULL AND kanon_org_role(org_id) IS NOT NULL)";

export const KANON_SUBSCRIPTIONS_SQL = `
CREATE TABLE IF NOT EXISTS subscriptions (
  id TEXT PRIMARY KEY,
  user_id TEXT REFERENCES users(id) ON DELETE CASCADE,
  org_id TEXT REFERENCES organizations(id) ON DELETE CASCADE,
  plan TEXT NOT NULL,
  starts_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  ends_at TIMESTAMPTZ,
  granted_by TEXT NOT NULL,
  note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT subscriptions_subject_check CHECK ((user_id IS NULL) <> (org_id IS NULL)),
  CONSTRAINT subscriptions_plan_check CHECK (plan IN ('pro', 'team')),
  CONSTRAINT subscriptions_window_check CHECK (ends_at IS NULL OR ends_at >= starts_at)
);
CREATE INDEX IF NOT EXISTS idx_subscriptions_user ON subscriptions (user_id) WHERE user_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_subscriptions_org ON subscriptions (org_id) WHERE org_id IS NOT NULL;

ALTER TABLE subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE subscriptions FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS kanon_rls_subscriptions_select ON subscriptions;
DROP POLICY IF EXISTS kanon_rls_subscriptions_write ON subscriptions;
CREATE POLICY kanon_rls_subscriptions_select ON subscriptions FOR SELECT USING (${READ_PRED});
CREATE POLICY kanon_rls_subscriptions_write ON subscriptions FOR ALL USING (kanon_rls_is_system()) WITH CHECK (kanon_rls_is_system());
`;

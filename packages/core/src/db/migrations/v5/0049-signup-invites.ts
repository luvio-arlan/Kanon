/**
 * Migration 0049 · WP1 invite-only signup: `signup_invites` stores only the SHA-256 of each code.
 * System-context only (`auth_bootstrap`); consumption is a single conditional UPDATE so a
 * single-use code can never be spent twice, even under concurrent registrations.
 */
export const KANON_SIGNUP_INVITES_SQL = `
CREATE TABLE IF NOT EXISTS signup_invites (
  id TEXT PRIMARY KEY,
  code_hash TEXT NOT NULL UNIQUE,
  created_by TEXT NOT NULL,
  max_uses INTEGER NOT NULL DEFAULT 1,
  used_count INTEGER NOT NULL DEFAULT 0,
  expires_at TIMESTAMPTZ NOT NULL,
  revoked_at TIMESTAMPTZ,
  note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT signup_invites_uses_check CHECK (max_uses > 0 AND used_count >= 0 AND used_count <= max_uses)
);

ALTER TABLE signup_invites ENABLE ROW LEVEL SECURITY;
ALTER TABLE signup_invites FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS kanon_rls_signup_invites_system ON signup_invites;
CREATE POLICY kanon_rls_signup_invites_system ON signup_invites FOR ALL
  USING (kanon_rls_is_system()) WITH CHECK (kanon_rls_is_system());
`;

/**
 * Migration 0047 · Wave W3 RLS closure:
 * Enables & forces RLS on the remaining 5 sensitive/control tables (`users`, `organizations`,
 * `jobs`, `login_lockouts`, `rate_limit_buckets`), adds SECURITY DEFINER helpers for phone lookup
 * and pending-invite org visibility, and blocks non-system `users.role` self-escalation.
 */
export const KANON_WAVE_W3_RLS_CLOSURE_SQL = `
CREATE OR REPLACE FUNCTION kanon_find_user_by_phone(phone_ text)
RETURNS TABLE(id text, display_name text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT u.id, u.display_name FROM users u WHERE u.phone_e164 = phone_ LIMIT 1
$$;

CREATE OR REPLACE FUNCTION kanon_has_pending_invite(oid_ text) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT EXISTS (
    SELECT 1 FROM org_invitations i
    WHERE i.org_id = oid_ AND i.invitee_user_id = kanon_rls_uid()
      AND i.accepted_at IS NULL AND i.revoked_at IS NULL AND i.expires_at > NOW()
  )
$$;

CREATE OR REPLACE FUNCTION kanon_guard_users_role_update() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.role IS DISTINCT FROM OLD.role AND NOT (kanon_rls_is_system() OR kanon_rls_open()) THEN
    RAISE EXCEPTION 'RLS_FORBIDDEN_ROLE_CHANGE' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS trg_kanon_users_role_guard ON users;
CREATE TRIGGER trg_kanon_users_role_guard
  BEFORE UPDATE ON users FOR EACH ROW EXECUTE FUNCTION kanon_guard_users_role_update();

ALTER TABLE users ENABLE ROW LEVEL SECURITY;
ALTER TABLE users FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS kanon_rls_users_select ON users;
DROP POLICY IF EXISTS kanon_rls_users_insert ON users;
DROP POLICY IF EXISTS kanon_rls_users_update ON users;
DROP POLICY IF EXISTS kanon_rls_users_delete ON users;
CREATE POLICY kanon_rls_users_select ON users FOR SELECT USING (
  kanon_rls_is_system() OR kanon_rls_open() OR id = kanon_rls_uid()
);
CREATE POLICY kanon_rls_users_insert ON users FOR INSERT WITH CHECK (
  kanon_rls_is_system() OR kanon_rls_open()
);
CREATE POLICY kanon_rls_users_update ON users FOR UPDATE
  USING (kanon_rls_is_system() OR kanon_rls_open() OR id = kanon_rls_uid())
  WITH CHECK (kanon_rls_is_system() OR kanon_rls_open() OR id = kanon_rls_uid());
CREATE POLICY kanon_rls_users_delete ON users FOR DELETE USING (
  kanon_rls_is_system() OR kanon_rls_open()
);

ALTER TABLE organizations ENABLE ROW LEVEL SECURITY;
ALTER TABLE organizations FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS kanon_rls_organizations_select ON organizations;
DROP POLICY IF EXISTS kanon_rls_organizations_write ON organizations;
CREATE POLICY kanon_rls_organizations_select ON organizations FOR SELECT USING (
  kanon_rls_is_system() OR kanon_rls_open()
  OR created_by = kanon_rls_uid()
  OR kanon_org_role(id) IS NOT NULL
  OR kanon_has_pending_invite(id)
);
CREATE POLICY kanon_rls_organizations_write ON organizations FOR ALL USING (
  kanon_rls_is_system() OR kanon_rls_open() OR kanon_org_role(id) = 'owner'
) WITH CHECK (
  kanon_rls_is_system() OR kanon_rls_open() OR kanon_org_role(id) = 'owner'
);

ALTER TABLE jobs ENABLE ROW LEVEL SECURITY;
ALTER TABLE jobs FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS kanon_rls_jobs_select ON jobs;
DROP POLICY IF EXISTS kanon_rls_jobs_insert ON jobs;
DROP POLICY IF EXISTS kanon_rls_jobs_update ON jobs;
DROP POLICY IF EXISTS kanon_rls_jobs_delete ON jobs;
CREATE POLICY kanon_rls_jobs_select ON jobs FOR SELECT USING (
  kanon_rls_is_system() OR kanon_rls_open() OR owner_user_id = kanon_rls_uid()
);
CREATE POLICY kanon_rls_jobs_insert ON jobs FOR INSERT WITH CHECK (
  kanon_rls_is_system() OR kanon_rls_open() OR owner_user_id = kanon_rls_uid()
);
CREATE POLICY kanon_rls_jobs_update ON jobs FOR UPDATE
  USING (kanon_rls_is_system() OR kanon_rls_open())
  WITH CHECK (kanon_rls_is_system() OR kanon_rls_open());
CREATE POLICY kanon_rls_jobs_delete ON jobs FOR DELETE USING (
  kanon_rls_is_system() OR kanon_rls_open()
);

ALTER TABLE login_lockouts ENABLE ROW LEVEL SECURITY;
ALTER TABLE login_lockouts FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS kanon_rls_login_lockouts_system ON login_lockouts;
CREATE POLICY kanon_rls_login_lockouts_system ON login_lockouts FOR ALL
  USING (kanon_rls_is_system()) WITH CHECK (kanon_rls_is_system());

ALTER TABLE rate_limit_buckets ENABLE ROW LEVEL SECURITY;
ALTER TABLE rate_limit_buckets FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS kanon_rls_rate_limit_buckets_system ON rate_limit_buckets;
CREATE POLICY kanon_rls_rate_limit_buckets_system ON rate_limit_buckets FOR ALL
  USING (kanon_rls_is_system()) WITH CHECK (kanon_rls_is_system());

REVOKE ALL ON FUNCTION
  kanon_find_user_by_phone(text),
  kanon_has_pending_invite(text)
FROM PUBLIC;

DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'kanon_app') THEN
    GRANT EXECUTE ON FUNCTION
      kanon_find_user_by_phone(text),
      kanon_has_pending_invite(text)
    TO kanon_app;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'kanon_app_local') THEN
    GRANT EXECUTE ON FUNCTION
      kanon_find_user_by_phone(text),
      kanon_has_pending_invite(text)
    TO kanon_app_local;
  END IF;
END $$;
`;

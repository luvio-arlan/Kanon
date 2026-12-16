function addFkIfMissing(
  table: string,
  column: string,
  constraintName: string,
  action: "CASCADE" | "SET NULL",
): string {
  const cleanup =
    action === "CASCADE"
      ? `DELETE FROM ${table} t WHERE t.${column} IS NOT NULL AND NOT EXISTS (SELECT 1 FROM theses th WHERE th.id = t.${column});`
      : `UPDATE ${table} t SET ${column} = NULL WHERE t.${column} IS NOT NULL AND NOT EXISTS (SELECT 1 FROM theses th WHERE th.id = t.${column});`;
  return `
${cleanup}
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = '${constraintName}') THEN
    ALTER TABLE ${table}
      ADD CONSTRAINT ${constraintName}
      FOREIGN KEY (${column}) REFERENCES theses(id) ON DELETE ${action};
  END IF;
END $$;`;
}

export const KANON_RLS_INTEGRITY_AND_CASCADES_SQL = `
DROP POLICY IF EXISTS kanon_rls_audit_log_select ON audit_log;
CREATE POLICY kanon_rls_audit_log_select ON audit_log FOR SELECT USING (
  kanon_rls_is_system() OR kanon_rls_open() OR actor_user_id = kanon_rls_uid()
  OR (org_id IS NOT NULL AND kanon_org_role(org_id) IN ('owner', 'pm', 'compliance'))
);

DROP POLICY IF EXISTS kanon_rls_org_invitations_write ON org_invitations;
CREATE POLICY kanon_rls_org_invitations_write ON org_invitations FOR ALL USING (
  kanon_rls_is_system() OR kanon_rls_open() OR kanon_org_role(org_id) = 'owner'
) WITH CHECK (
  kanon_rls_is_system() OR kanon_rls_open() OR kanon_org_role(org_id) = 'owner'
);
${addFkIfMissing("thesis_peers", "thesis_id", "fk_thesis_peers_thesis_id", "CASCADE")}
${addFkIfMissing("mcp_proposals", "thesis_id", "fk_mcp_proposals_thesis_id", "CASCADE")}
${addFkIfMissing("alert_rules", "thesis_id", "fk_alert_rules_thesis_id", "CASCADE")}
${addFkIfMissing("inbox_items", "thesis_id", "fk_inbox_items_thesis_id", "SET NULL")}
${addFkIfMissing("ai_usage", "thesis_id", "fk_ai_usage_thesis_id", "SET NULL")}
`;

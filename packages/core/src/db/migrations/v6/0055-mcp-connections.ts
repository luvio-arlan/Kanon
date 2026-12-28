/**
 * Migration 0055 · Outbound MCP connections: the MCP servers a user plugs into their own Agent.
 * Credentials and in-flight OAuth state live only inside AES-256-GCM envelopes bound to the user
 * and connection id. `tools_json` keeps the server's tool list with a per-tool `allowed` flag.
 */
const USER_PRED = "kanon_rls_is_system() OR kanon_rls_open() OR user_id = kanon_rls_uid()";

export const KANON_MCP_CONNECTIONS_SQL = `
CREATE TABLE IF NOT EXISTS mcp_connections (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  name TEXT NOT NULL,
  url TEXT NOT NULL,
  auth_kind TEXT NOT NULL DEFAULT 'none',
  status TEXT NOT NULL DEFAULT 'connected',
  encrypted_credentials TEXT,
  encrypted_pending TEXT,
  token_hint TEXT,
  enabled BOOLEAN NOT NULL DEFAULT TRUE,
  server_name TEXT,
  tools_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  last_checked_at TIMESTAMPTZ,
  last_error TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT mcp_connections_auth_kind_check CHECK (auth_kind IN ('none', 'bearer', 'oauth')),
  CONSTRAINT mcp_connections_status_check CHECK (status IN ('connected', 'needs_auth', 'error'))
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_mcp_connections_user_url ON mcp_connections (user_id, url);

ALTER TABLE mcp_connections ENABLE ROW LEVEL SECURITY;
ALTER TABLE mcp_connections FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS kanon_rls_mcp_connections_select ON mcp_connections;
DROP POLICY IF EXISTS kanon_rls_mcp_connections_write ON mcp_connections;
CREATE POLICY kanon_rls_mcp_connections_select ON mcp_connections FOR SELECT USING (${USER_PRED});
CREATE POLICY kanon_rls_mcp_connections_write ON mcp_connections FOR ALL USING (${USER_PRED}) WITH CHECK (${USER_PRED});
`;

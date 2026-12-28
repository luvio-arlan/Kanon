import { sql } from "drizzle-orm";
import { boolean, check, jsonb, pgTable, text, timestamp, uniqueIndex } from "drizzle-orm/pg-core";
import type {
  McpAuthKind,
  McpConnectionStatus,
  McpRemoteTool,
} from "../../contracts/ops/mcp-connection-contracts";
import { kanonUserOwnedPolicies } from "../repositories/security/rls-policies";

export const mcpConnectionsTable = pgTable(
  "mcp_connections",
  {
    id: text("id").primaryKey(),
    userId: text("user_id").notNull(),
    name: text("name").notNull(),
    url: text("url").notNull(),
    authKind: text("auth_kind").$type<McpAuthKind>().notNull().default("none"),
    status: text("status").$type<McpConnectionStatus>().notNull().default("connected"),
    encryptedCredentials: text("encrypted_credentials"),
    encryptedPending: text("encrypted_pending"),
    tokenHint: text("token_hint"),
    enabled: boolean("enabled").notNull().default(true),
    serverName: text("server_name"),
    toolsJson: jsonb("tools_json").$type<McpRemoteTool[]>().notNull().default([]),
    lastCheckedAt: timestamp("last_checked_at", { withTimezone: true }),
    lastError: text("last_error"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("idx_mcp_connections_user_url").on(t.userId, t.url),
    check("mcp_connections_auth_kind_check", sql`${t.authKind} IN ('none', 'bearer', 'oauth')`),
    check("mcp_connections_status_check", sql`${t.status} IN ('connected', 'needs_auth', 'error')`),
    ...kanonUserOwnedPolicies("mcp_connections"),
  ],
).enableRLS();

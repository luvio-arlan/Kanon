import crypto from "node:crypto";
import { and, asc, eq } from "drizzle-orm";
import { z } from "zod";
import type {
  McpAuthKind,
  McpConnectionStatus,
  McpConnectionSummary,
  McpRemoteTool,
} from "../../../contracts/ops/mcp-connection-contracts";
import { decryptSecretEnvelope, encryptSecretEnvelope } from "../../../security/secret-envelope";
import type { KanonDb } from "../../client";
import { mcpConnectionsTable } from "../../schema";

const McpCredentialsSchema = z.object({
  accessToken: z.string(),
  refreshToken: z.string().optional(),
  expiresAt: z.number().optional(),
  clientId: z.string().optional(),
  clientSecret: z.string().optional(),
  tokenEndpoint: z.string().optional(),
  resource: z.string().optional(),
});
export type McpCredentials = z.infer<typeof McpCredentialsSchema>;

const McpPendingAuthorizationSchema = z.object({
  state: z.string(),
  codeVerifier: z.string(),
  clientId: z.string(),
  clientSecret: z.string().optional(),
  tokenEndpoint: z.string(),
  redirectUri: z.string(),
  resource: z.string(),
  expiresAt: z.number(),
});
export type McpPendingAuthorization = z.infer<typeof McpPendingAuthorizationSchema>;

export interface McpConnectionRecord extends McpConnectionSummary {
  remoteTools: McpRemoteTool[];
  credentials: McpCredentials | null;
  pending: McpPendingAuthorization | null;
}

export interface McpConnectionPatch {
  authKind?: McpAuthKind;
  status?: McpConnectionStatus;
  enabled?: boolean;
  serverName?: string | null;
  tools?: McpRemoteTool[];
  lastError?: string | null;
  lastCheckedAt?: Date;
  credentials?: McpCredentials | null;
  pending?: McpPendingAuthorization | null;
}

type Row = typeof mcpConnectionsTable.$inferSelect;

const envelopeContext = (userId: string, id: string) => ({
  purpose: "mcp" as const,
  userId,
  provider: id,
});

function seal(value: object | null, userId: string, id: string): string | null {
  return value ? encryptSecretEnvelope(JSON.stringify(value), envelopeContext(userId, id)) : null;
}

function open<T>(
  schema: z.ZodType<T>,
  payload: string | null,
  userId: string,
  id: string,
): T | null {
  const plain = payload ? decryptSecretEnvelope(payload, envelopeContext(userId, id)) : null;
  return plain ? (schema.safeParse(JSON.parse(plain)).data ?? null) : null;
}

function tokenHint(credentials: McpCredentials | null): string | null {
  if (!credentials) return null;
  return credentials.accessToken.length > 8 ? `••••${credentials.accessToken.slice(-4)}` : "••••";
}

function toSummary(row: Row): McpConnectionSummary {
  return {
    id: row.id,
    name: row.name,
    url: row.url,
    authKind: row.authKind,
    status: row.status,
    tokenHint: row.tokenHint,
    enabled: row.enabled,
    serverName: row.serverName,
    tools: row.toolsJson.map(({ inputSchema: _schema, ...tool }) => tool),
    lastCheckedAt: row.lastCheckedAt?.toISOString() ?? null,
    lastError: row.lastError,
    createdAt: row.createdAt.toISOString(),
  };
}

function toRecord(row: Row): McpConnectionRecord {
  return {
    ...toSummary(row),
    remoteTools: row.toolsJson,
    credentials: open(McpCredentialsSchema, row.encryptedCredentials, row.userId, row.id),
    pending: open(McpPendingAuthorizationSchema, row.encryptedPending, row.userId, row.id),
  };
}

const owned = (userId: string, id: string) =>
  and(eq(mcpConnectionsTable.id, id), eq(mcpConnectionsTable.userId, userId));

function toColumns(patch: McpConnectionPatch, userId: string, id: string) {
  const { credentials, pending, tools, ...plain } = patch;
  return {
    ...plain,
    ...(tools ? { toolsJson: tools } : {}),
    ...(credentials === undefined
      ? {}
      : {
          encryptedCredentials: seal(credentials, userId, id),
          tokenHint: tokenHint(credentials),
        }),
    ...(pending === undefined ? {} : { encryptedPending: seal(pending, userId, id) }),
  };
}

export async function listMcpConnections(
  db: KanonDb,
  userId: string,
): Promise<McpConnectionSummary[]> {
  const rows = await db
    .select()
    .from(mcpConnectionsTable)
    .where(eq(mcpConnectionsTable.userId, userId))
    .orderBy(asc(mcpConnectionsTable.createdAt));
  return rows.map(toSummary);
}

export async function getMcpConnection(
  db: KanonDb,
  userId: string,
  id: string,
): Promise<McpConnectionRecord | null> {
  const [row] = await db.select().from(mcpConnectionsTable).where(owned(userId, id)).limit(1);
  return row ? toRecord(row) : null;
}

export async function listActiveMcpConnections(
  db: KanonDb,
  userId: string,
): Promise<McpConnectionRecord[]> {
  const rows = await db
    .select()
    .from(mcpConnectionsTable)
    .where(
      and(
        eq(mcpConnectionsTable.userId, userId),
        eq(mcpConnectionsTable.enabled, true),
        eq(mcpConnectionsTable.status, "connected"),
      ),
    )
    .orderBy(asc(mcpConnectionsTable.createdAt));
  return rows.filter((row) => row.toolsJson.some((tool) => tool.allowed)).map(toRecord);
}

export async function createMcpConnection(
  db: KanonDb,
  userId: string,
  input: { name: string; url: string } & McpConnectionPatch,
): Promise<McpConnectionSummary | null> {
  const { name, url, ...patch } = input;
  const id = `mcp_${crypto.randomUUID()}`;
  const [row] = await db
    .insert(mcpConnectionsTable)
    .values({ id, userId, name, url, ...toColumns(patch, userId, id) })
    .onConflictDoNothing({ target: [mcpConnectionsTable.userId, mcpConnectionsTable.url] })
    .returning();
  return row ? toSummary(row) : null;
}

export async function updateMcpConnection(
  db: KanonDb,
  userId: string,
  id: string,
  patch: McpConnectionPatch,
): Promise<McpConnectionSummary | null> {
  const [row] = await db
    .update(mcpConnectionsTable)
    .set({ ...toColumns(patch, userId, id), updatedAt: new Date() })
    .where(owned(userId, id))
    .returning();
  return row ? toSummary(row) : null;
}

export async function deleteMcpConnection(
  db: KanonDb,
  userId: string,
  id: string,
): Promise<boolean> {
  const rows = await db.delete(mcpConnectionsTable).where(owned(userId, id)).returning();
  return rows.length > 0;
}

import {
  beginMcpAuthorization,
  type ExternalMcpSource,
  McpRequestError,
  openMcpSession,
  refreshMcpCredentials,
} from "@kanon/ai";
import type { McpConnectionStatus, McpConnectionSummary, McpRemoteTool } from "@kanon/core";
import {
  listActiveMcpConnections,
  type McpConnectionPatch,
  type McpConnectionRecord,
  updateMcpConnection,
} from "@kanon/core/db";
import { appUrl } from "@/app/app-url";
import type { WithDbFn } from "../research/agent-evidence";

const CALLBACK_PATH = "/api/mcp/oauth/callback";

export type McpProbe =
  | { ok: true; serverName: string; tools: McpRemoteTool[] }
  | { ok: false; needsAuth: boolean; challenge: string | null; message: string };

export function resolveMcpRedirectUri(request: Request): string {
  if (process.env.VERCEL_ENV === "production") return new URL(CALLBACK_PATH, appUrl).toString();
  const { protocol, host } = new URL(request.url);
  return `${protocol}//${request.headers.get("host") ?? host}${CALLBACK_PATH}`;
}

export async function probeMcpServer(url: string, accessToken?: string): Promise<McpProbe> {
  try {
    const session = await openMcpSession({ url, accessToken });
    return { ok: true, serverName: session.serverName, tools: await session.listTools() };
  } catch (err) {
    if (!(err instanceof McpRequestError)) throw err;
    return {
      ok: false,
      needsAuth: err.kind === "auth",
      challenge: err.wwwAuthenticate,
      message: err.message,
    };
  }
}

export function carryOverPermissions(
  previous: readonly McpRemoteTool[],
  next: readonly McpRemoteTool[],
): McpRemoteTool[] {
  const known = new Map(previous.map((tool) => [tool.name, tool]));
  return next.map((tool) => {
    const before = known.get(tool.name);
    return before && before.readOnly === tool.readOnly
      ? { ...tool, allowed: before.allowed }
      : tool;
  });
}

export function patchFromProbe(
  probe: McpProbe,
  previous: readonly McpRemoteTool[] = [],
): McpConnectionPatch {
  const lastCheckedAt = new Date();
  if (!probe.ok) {
    const status: McpConnectionStatus = probe.needsAuth ? "needs_auth" : "error";
    return { status, lastError: probe.message, lastCheckedAt };
  }
  return {
    status: "connected",
    serverName: probe.serverName,
    tools: carryOverPermissions(previous, probe.tools),
    lastError: null,
    lastCheckedAt,
  };
}

export async function startMcpSignIn(
  request: Request,
  connection: Pick<McpConnectionSummary, "id" | "url">,
  challenge: string | null,
) {
  try {
    const started = await beginMcpAuthorization({
      url: connection.url,
      challenge,
      redirectUri: resolveMcpRedirectUri(request),
      connectionId: connection.id,
    });
    return { ok: true as const, ...started };
  } catch (err) {
    if (!(err instanceof McpRequestError)) throw err;
    return { ok: false as const, message: err.message };
  }
}

export async function freshAccessToken(
  withDb: WithDbFn,
  userId: string,
  connection: McpConnectionRecord,
): Promise<string | undefined> {
  if (!connection.credentials) return undefined;
  const refreshed = await refreshMcpCredentials(connection.credentials);
  if (!refreshed) return connection.credentials.accessToken;
  await withDb((tx) => updateMcpConnection(tx, userId, connection.id, { credentials: refreshed }));
  return refreshed.accessToken;
}

export async function loadExternalSources(
  withDb: WithDbFn,
  userId: string,
): Promise<ExternalMcpSource[]> {
  const connections = await withDb((tx) => listActiveMcpConnections(tx, userId));
  const sources = await Promise.all(
    connections.map(async (connection): Promise<ExternalMcpSource | null> => {
      try {
        const accessToken = await freshAccessToken(withDb, userId, connection);
        const { name, url, remoteTools: tools } = connection;
        return { name, url, accessToken, tools };
      } catch (err) {
        if (!(err instanceof McpRequestError)) throw err;
        await withDb((tx) =>
          updateMcpConnection(tx, userId, connection.id, {
            status: err.kind === "auth" ? "needs_auth" : "error",
            lastError: err.message,
          }),
        );
        return null;
      }
    }),
  );
  return sources.filter((source) => source !== null);
}

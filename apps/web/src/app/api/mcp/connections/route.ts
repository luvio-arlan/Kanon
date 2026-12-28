import { safeMcpEndpoint } from "@kanon/ai";
import {
  CreateMcpConnectionRequestSchema,
  DeleteOkResponseSchema,
  type McpConnectionResponse,
  McpConnectionResponseSchema,
  McpConnectionsResponseSchema,
  type UpdateMcpConnectionRequest,
  UpdateMcpConnectionRequestSchema,
} from "@kanon/core";
import {
  createMcpConnection,
  deleteMcpConnection,
  getMcpConnection,
  type KanonDb,
  listMcpConnections,
  type McpConnectionPatch,
  type McpConnectionRecord,
  updateMcpConnection,
} from "@kanon/core/db";
import { loadAccountPlan } from "../../_lib/account/account-plan";
import { requireWorkspaceContext } from "../../_lib/auth-session";
import { jsonError, jsonOk, readValidatedBody } from "../../_lib/http";
import {
  freshAccessToken,
  type McpProbe,
  patchFromProbe,
  probeMcpServer,
  startMcpSignIn,
} from "../../_lib/mcp/connection-service";
import {
  checkPrincipalRateLimit,
  checkWriteRateLimit,
  verifySameOrigin,
} from "../../_lib/request-guards";
import type { WithDbFn } from "../../_lib/research/agent-evidence";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const MCP_CONNECT_POLICY = { bucket: "mcp_connect", maxRequests: 20, windowMs: 60_000 };

const respond = (payload: McpConnectionResponse, startedAt: number, status = 200) =>
  jsonOk(McpConnectionResponseSchema.parse(payload), startedAt, status);

const notFound = (startedAt: number) =>
  jsonError("未找到该 MCP 连接。", 404, startedAt, "NOT_FOUND");

async function listWithLimit(tx: KanonDb, userId: string) {
  const connections = await listMcpConnections(tx, userId);
  const { entitlements } = await loadAccountPlan(tx, userId);
  return { connections, limit: entitlements.mcpConnections };
}

export async function GET() {
  const startedAt = performance.now();
  const auth = await requireWorkspaceContext(startedAt);
  if (!auth.ok) return auth.response;
  const payload = await auth.withDb((tx) => listWithLimit(tx, auth.user.id));
  return jsonOk(McpConnectionsResponseSchema.parse(payload), startedAt);
}

async function guardWrite(request: Request, startedAt: number) {
  const originErr = verifySameOrigin(request, startedAt);
  if (originErr) return { ok: false as const, response: originErr };
  const auth = await requireWorkspaceContext(startedAt);
  if (!auth.ok) return auth;
  const rateErr = await checkPrincipalRateLimit(auth.user.id, MCP_CONNECT_POLICY, startedAt);
  return rateErr ? { ok: false as const, response: rateErr } : auth;
}

async function refuseNewConnection(
  withDb: WithDbFn,
  userId: string,
  url: string,
  startedAt: number,
) {
  const { connections: existing, limit } = await withDb((tx) => listWithLimit(tx, userId));
  if (existing.length >= limit) {
    return jsonError(`当前方案最多接入 ${limit} 个 MCP 服务。`, 400, startedAt, "LIMIT");
  }
  return existing.some((item) => item.url === url)
    ? jsonError("该服务已经接入。", 409, startedAt, "DUPLICATE")
    : null;
}

export async function POST(request: Request) {
  const startedAt = performance.now();
  const auth = await guardWrite(request, startedAt);
  if (!auth.ok) return auth.response;
  const parsed = await readValidatedBody(
    request,
    startedAt,
    CreateMcpConnectionRequestSchema,
    "MCP 连接参数不合法。",
  );
  if (!parsed.ok) return parsed.response;
  const url = safeMcpEndpoint(parsed.data.url);
  if (!url) {
    return jsonError(
      "请填写公网 HTTPS 地址，地址中不要包含密钥或查询参数。",
      400,
      startedAt,
      "INVALID_URL",
    );
  }
  const userId = auth.user.id;
  const refusal = await refuseNewConnection(auth.withDb, userId, url, startedAt);
  if (refusal) return refusal;
  const token = parsed.data.token || undefined;
  const probe = await probeMcpServer(url, token);
  if (!probe.ok && (token || !probe.needsAuth)) {
    return jsonError(probe.message, 422, startedAt, "MCP_UNREACHABLE");
  }
  const created = await auth.withDb((tx) =>
    createMcpConnection(tx, userId, {
      name: parsed.data.name,
      url,
      authKind: token ? "bearer" : probe.ok ? "none" : "oauth",
      credentials: token ? { accessToken: token } : null,
      ...patchFromProbe(probe),
    }),
  );
  if (!created) return jsonError("该服务已经接入。", 409, startedAt, "DUPLICATE");
  if (probe.ok) return respond({ connection: created, authorizeUrl: null }, startedAt, 201);
  const signIn = await signInConnection(request, auth.withDb, userId, created, probe.challenge);
  if (!signIn.ok) {
    await auth.withDb((tx) => deleteMcpConnection(tx, userId, created.id));
    return jsonError(signIn.message, 422, startedAt, "MCP_AUTH_UNSUPPORTED");
  }
  return respond(signIn.payload, startedAt, 201);
}

async function signInConnection(
  request: Request,
  withDb: WithDbFn,
  userId: string,
  connection: McpConnectionResponse["connection"],
  challenge: string | null,
) {
  const started = await startMcpSignIn(request, connection, challenge);
  if (!started.ok) return started;
  const saved = await withDb((tx) =>
    updateMcpConnection(tx, userId, connection.id, {
      pending: started.pending,
      status: "needs_auth",
      lastError: null,
    }),
  );
  return {
    ok: true as const,
    payload: { connection: saved ?? connection, authorizeUrl: started.authorizeUrl },
  };
}

async function recheck(withDb: WithDbFn, userId: string, record: McpConnectionRecord) {
  const token = await freshAccessToken(withDb, userId, record).catch(() => undefined);
  return probeMcpServer(record.url, token);
}

function buildPatch(
  change: UpdateMcpConnectionRequest,
  record: McpConnectionRecord,
  probe: McpProbe | null,
): McpConnectionPatch {
  const patch: McpConnectionPatch = probe ? patchFromProbe(probe, record.remoteTools) : {};
  if (change.enabled !== undefined) patch.enabled = change.enabled;
  if (change.allowedTools) {
    const allowed = new Set(change.allowedTools);
    patch.tools = (patch.tools ?? record.remoteTools).map((tool) => ({
      ...tool,
      allowed: allowed.has(tool.name),
    }));
  }
  return patch;
}

export async function PATCH(request: Request) {
  const startedAt = performance.now();
  const auth = await guardWrite(request, startedAt);
  if (!auth.ok) return auth.response;
  const parsed = await readValidatedBody(
    request,
    startedAt,
    UpdateMcpConnectionRequestSchema,
    "MCP 连接参数不合法。",
  );
  if (!parsed.ok) return parsed.response;
  const { id, refresh } = parsed.data;
  const userId = auth.user.id;
  const record = await auth.withDb((tx) => getMcpConnection(tx, userId, id));
  if (!record) return notFound(startedAt);
  const probe = refresh ? await recheck(auth.withDb, userId, record) : null;
  const patch = buildPatch(parsed.data, record, probe);
  const updated = await auth.withDb((tx) => updateMcpConnection(tx, userId, id, patch));
  if (!updated) return notFound(startedAt);
  if (probe && !probe.ok && probe.needsAuth && record.authKind === "oauth") {
    const signIn = await signInConnection(request, auth.withDb, userId, updated, probe.challenge);
    if (signIn.ok) return respond(signIn.payload, startedAt);
  }
  return respond({ connection: updated, authorizeUrl: null }, startedAt);
}

export async function DELETE(request: Request) {
  const startedAt = performance.now();
  const originErr = verifySameOrigin(request, startedAt);
  if (originErr) return originErr;
  const auth = await requireWorkspaceContext(startedAt);
  if (!auth.ok) return auth.response;
  const rateErr = await checkWriteRateLimit(auth.user.id, startedAt);
  if (rateErr) return rateErr;
  const id = new URL(request.url).searchParams.get("id")?.trim();
  if (!id) return jsonError("请指定要移除的连接。", 400, startedAt, "INVALID");
  const removed = await auth.withDb((tx) => deleteMcpConnection(tx, auth.user.id, id));
  if (!removed) return notFound(startedAt);
  return jsonOk(DeleteOkResponseSchema.parse({ ok: true }), startedAt);
}

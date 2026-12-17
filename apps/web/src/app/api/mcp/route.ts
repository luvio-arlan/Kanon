import { type ApiTokenScope, McpJsonRpcRequestSchema } from "@kanon/core";
import type { KanonDb } from "@kanon/core/db";
import { NextResponse } from "next/server";
import { requireMcpAuthContext } from "../_lib/auth-session";
import { apiHeaders, jsonOk, readJsonBody, resolveRequestId } from "../_lib/http";
import { logStructuredApiEvent } from "../_lib/logger";
import {
  checkPersistentRateLimit,
  checkPrincipalRateLimit,
  verifySameOrigin,
} from "../_lib/request-guards";
import { type LiveQuotes, liveQuoteScope, loadLiveQuotes } from "./_mcp-pricing";
import { executeMcpResearchTool, isMcpResearchTool } from "./_mcp-research-tools";
import {
  executeMcpToolCall,
  listMcpResources,
  MCP_TOOL_DEFINITIONS,
  readMcpResource,
} from "./_mcp-tools";

export const dynamic = "force-dynamic";

const MCP_RATE_POLICY = { bucket: "mcp_rpc", maxRequests: 90, windowMs: 60 * 1000 };
const MCP_PROTOCOL_VERSION = "2025-03-26";

function rpcSuccess(id: string | number | null | undefined, result: unknown, startedAt: number) {
  return NextResponse.json(
    { jsonrpc: "2.0", id: id ?? null, result },
    { status: 200, headers: apiHeaders(startedAt) },
  );
}

function rpcError(
  id: string | number | null | undefined,
  code: number,
  message: string,
  startedAt: number,
) {
  return NextResponse.json(
    { jsonrpc: "2.0", id: id ?? null, error: { code, message } },
    { status: 200, headers: apiHeaders(startedAt) },
  );
}

export async function GET(request: Request) {
  const startedAt = performance.now();
  const rateErr = await checkPersistentRateLimit(request, MCP_RATE_POLICY, startedAt);
  if (rateErr) return rateErr;
  const auth = await requireMcpAuthContext(request, startedAt);
  if (!auth.ok) return auth.response;
  const principalErr = await checkPrincipalRateLimit(auth.user.id, MCP_RATE_POLICY, startedAt);
  if (principalErr) return principalErr;

  return jsonOk(
    {
      name: "kanon-research-os",
      version: "3.0.0",
      protocolVersion: MCP_PROTOCOL_VERSION,
      transport: "streamable-http",
      authMethod: auth.authMethod,
      scope: auth.scope,
      toolsCount: MCP_TOOL_DEFINITIONS.length,
    },
    startedAt,
  );
}

function toolArguments(rpcParams: Record<string, unknown>): Record<string, unknown> {
  const args = rpcParams.arguments;
  return args && typeof args === "object" && !Array.isArray(args)
    ? (args as Record<string, unknown>)
    : {};
}

function toolCallResult(
  id: string | number | null | undefined,
  outcome: { isError?: boolean; payload: unknown },
  startedAt: number,
) {
  return rpcSuccess(
    id,
    {
      isError: Boolean(outcome.isError),
      content: [{ type: "text", text: JSON.stringify(outcome.payload, null, 2) }],
    },
    startedAt,
  );
}

async function executeWorkspaceRpcInTx(
  tx: KanonDb,
  params: {
    id: string | number | null | undefined;
    method: string;
    rpcParams: Record<string, unknown>;
    userId: string;
    scope: ApiTokenScope;
    startedAt: number;
    quotes: LiveQuotes;
  },
) {
  const { id, method, rpcParams, userId, scope, startedAt, quotes } = params;
  if (method === "tools/call") {
    const name = typeof rpcParams.name === "string" ? rpcParams.name : "";
    const args = toolArguments(rpcParams);
    const outcome = await executeMcpToolCall(tx, userId, name, args, scope, quotes);
    return toolCallResult(id, outcome, startedAt);
  }
  if (method === "resources/list") {
    return rpcSuccess(id, { resources: await listMcpResources(tx, userId) }, startedAt);
  }
  if (method === "resources/read") {
    const uri = typeof rpcParams.uri === "string" ? rpcParams.uri : "";
    const resource = await readMcpResource(tx, userId, uri, quotes);
    if (!resource) return rpcError(id, -32602, `Resource not found: ${uri}`, startedAt);
    return rpcSuccess(id, { contents: [resource] }, startedAt);
  }
  return rpcError(id, -32601, `Method not found: ${method}`, startedAt);
}

async function dispatchWorkspaceRpc(params: {
  id: string | number | null | undefined;
  method: string;
  rpcParams: Record<string, unknown>;
  userId: string;
  scope: ApiTokenScope;
  withDb: <T>(fn: (tx: KanonDb) => Promise<T>) => Promise<T>;
  startedAt: number;
}) {
  const toolName = typeof params.rpcParams.name === "string" ? params.rpcParams.name : "";
  if (params.method === "tools/call" && isMcpResearchTool(toolName)) {
    const outcome = await executeMcpResearchTool({
      withDb: params.withDb,
      userId: params.userId,
      name: toolName,
      args: toolArguments(params.rpcParams),
    });
    return toolCallResult(params.id, outcome, params.startedAt);
  }
  const quoteScope = liveQuoteScope(params.method, params.rpcParams);
  const quotes = quoteScope
    ? await loadLiveQuotes(params.withDb, params.userId, quoteScope.ticker)
    : {};
  return params.withDb((tx) => executeWorkspaceRpcInTx(tx, { ...params, quotes }));
}

async function dispatchRpcMethod(params: {
  id: string | number | null | undefined;
  method: string;
  rpcParams: Record<string, unknown>;
  userId: string;
  scope: ApiTokenScope;
  withDb: <T>(fn: (tx: KanonDb) => Promise<T>) => Promise<T>;
  startedAt: number;
}) {
  const { id, method, startedAt } = params;
  if (method === "initialize") {
    return rpcSuccess(
      id,
      {
        protocolVersion: MCP_PROTOCOL_VERSION,
        capabilities: { tools: { listChanged: false }, resources: { listChanged: false } },
        serverInfo: { name: "kanon-research-os", version: "3.0.0" },
      },
      startedAt,
    );
  }
  if (method === "notifications/initialized" || id === undefined) {
    return new NextResponse(null, { status: 202, headers: apiHeaders(startedAt) });
  }
  if (method === "ping") {
    return rpcSuccess(id, {}, startedAt);
  }
  if (method === "tools/list") {
    return rpcSuccess(id, { tools: MCP_TOOL_DEFINITIONS }, startedAt);
  }
  return dispatchWorkspaceRpc(params).catch((err) => {
    logStructuredApiEvent({
      level: "error",
      requestId: resolveRequestId(),
      route: "/api/mcp",
      status: 500,
      durationMs: Math.round(performance.now() - startedAt),
      code: "MCP_INTERNAL_ERROR",
      userId: params.userId,
      message: err instanceof Error ? err.message : String(err),
    });
    return rpcError(id, -32603, "Internal server error while executing MCP method.", startedAt);
  });
}

export async function POST(request: Request) {
  const startedAt = performance.now();
  const originErr = verifySameOrigin(request, startedAt, { allowBearerBypass: true });
  if (originErr) return originErr;
  const rateErr = await checkPersistentRateLimit(request, MCP_RATE_POLICY, startedAt);
  if (rateErr) return rateErr;
  const auth = await requireMcpAuthContext(request, startedAt);
  if (!auth.ok) return auth.response;
  const principalErr = await checkPrincipalRateLimit(auth.user.id, MCP_RATE_POLICY, startedAt);
  if (principalErr) return principalErr;

  const body = await readJsonBody(request, startedAt);
  if (!body.ok) return body.response;

  const parsed = McpJsonRpcRequestSchema.safeParse(body.data);
  if (!parsed.success) {
    return rpcError(null, -32600, "Invalid JSON-RPC 2.0 request payload.", startedAt);
  }
  return dispatchRpcMethod({
    id: parsed.data.id,
    method: parsed.data.method,
    rpcParams: parsed.data.params ?? {},
    userId: auth.user.id,
    scope: auth.scope,
    withDb: auth.withDb,
    startedAt,
  });
}

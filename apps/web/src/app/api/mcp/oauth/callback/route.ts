import { finishMcpAuthorization, McpRequestError, matchesPendingState } from "@kanon/ai";
import { getMcpConnection, updateMcpConnection } from "@kanon/core/db";
import { requireWorkspaceContext } from "../../../_lib/auth-session";
import {
  patchFromProbe,
  probeMcpServer,
  resolveMcpRedirectUri,
} from "../../../_lib/mcp/connection-service";
import { checkPrincipalRateLimit } from "../../../_lib/request-guards";
import type { WithDbFn } from "../../../_lib/research/agent-evidence";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const MCP_CALLBACK_POLICY = { bucket: "mcp_callback", maxRequests: 20, windowMs: 60_000 };

function finish(request: Request, ok: boolean): Response {
  const target = new URL("/connected", resolveMcpRedirectUri(request));
  target.searchParams.set("status", ok ? "ok" : "failed");
  return new Response(null, {
    status: 303,
    headers: { Location: target.toString(), "Referrer-Policy": "no-referrer" },
  });
}

async function completeSignIn(
  withDb: WithDbFn,
  userId: string,
  state: string,
  code: string,
): Promise<boolean> {
  const id = state.slice(0, state.lastIndexOf("."));
  const record = await withDb((tx) => getMcpConnection(tx, userId, id));
  if (!record?.pending || !matchesPendingState(record.pending, state)) return false;
  const { pending } = record;
  await withDb((tx) => updateMcpConnection(tx, userId, id, { pending: null }));
  try {
    const credentials = await finishMcpAuthorization(pending, code);
    const probe = await probeMcpServer(record.url, credentials.accessToken);
    await withDb((tx) =>
      updateMcpConnection(tx, userId, id, {
        authKind: "oauth",
        credentials,
        ...patchFromProbe(probe, record.remoteTools),
      }),
    );
    return probe.ok;
  } catch (err) {
    if (!(err instanceof McpRequestError)) throw err;
    await withDb((tx) => updateMcpConnection(tx, userId, id, { lastError: err.message }));
    return false;
  }
}

export async function GET(request: Request) {
  const startedAt = performance.now();
  const auth = await requireWorkspaceContext(startedAt);
  if (!auth.ok) return auth.response;
  const rateErr = await checkPrincipalRateLimit(auth.user.id, MCP_CALLBACK_POLICY, startedAt);
  if (rateErr) return rateErr;
  const query = new URL(request.url).searchParams;
  const state = query.get("state") ?? "";
  const code = query.get("code") ?? "";
  if (!state.includes(".") || !code) return finish(request, false);
  return finish(request, await completeSignIn(auth.withDb, auth.user.id, state, code));
}

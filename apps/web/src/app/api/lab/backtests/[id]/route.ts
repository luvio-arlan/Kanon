import { getBacktestRun } from "@kanon/core/db";
import { requireWorkspaceContext } from "../../../_lib/auth-session";
import { jsonError, jsonOk } from "../../../_lib/http";

export const dynamic = "force-dynamic";

interface RouteContext {
  params: Promise<{ id: string }>;
}

/** One saved Strategy Lab run; another tenant's id is indistinguishable from a missing one. */
export async function GET(_request: Request, context: RouteContext) {
  const startedAt = performance.now();
  const auth = await requireWorkspaceContext(startedAt);
  if (!auth.ok) return auth.response;
  const { id } = await context.params;
  const run = await auth.withDb((tx) => getBacktestRun(tx, auth.user.id, id.slice(0, 80)));
  if (!run) return jsonError("回测记录不存在。", 404, startedAt, "NOT_FOUND");
  return jsonOk(run, startedAt);
}

import { UsageBatchRequestSchema } from "@kanon/core";
import { recordUsageEvents } from "@kanon/core/db";
import { requireWorkspaceContext } from "../../_lib/auth-session";
import { jsonOk, readValidatedBody } from "../../_lib/http";
import { checkPrincipalRateLimit, verifySameOrigin } from "../../_lib/request-guards";

export const dynamic = "force-dynamic";

const USAGE_RATE_POLICY = {
  bucket: "telemetry_usage",
  maxRequests: 60,
  windowMs: 10 * 60 * 1000,
};

export async function POST(request: Request) {
  const startedAt = performance.now();
  const csrfErr = verifySameOrigin(request, startedAt);
  if (csrfErr) return csrfErr;
  const auth = await requireWorkspaceContext(startedAt);
  if (!auth.ok) return auth.response;
  const rateErr = await checkPrincipalRateLimit(auth.user.id, USAGE_RATE_POLICY, startedAt);
  if (rateErr) return rateErr;
  const parsed = await readValidatedBody(
    request,
    startedAt,
    UsageBatchRequestSchema,
    "使用计数格式不正确。",
    8 * 1024,
  );
  if (!parsed.ok) return parsed.response;
  const accepted = await auth.withDb((tx) =>
    recordUsageEvents(tx, auth.user.id, parsed.data.events),
  );
  return jsonOk({ accepted }, startedAt, 202);
}

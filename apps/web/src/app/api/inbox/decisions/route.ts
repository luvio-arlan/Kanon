import { DisciplineDecisionRequestSchema } from "@kanon/core";
import { recordDisciplineDecision } from "@kanon/core/db";
import { requireWorkspaceContext } from "../../_lib/auth-session";
import { jsonError, jsonOk, readValidatedBody } from "../../_lib/http";
import { checkWriteRateLimit, verifySameOrigin } from "../../_lib/request-guards";

export const dynamic = "force-dynamic";

const FAILURES = {
  NOT_FOUND: { status: 404, message: "提醒不存在。" },
  NOT_ELIGIBLE: { status: 422, message: "该提醒无需决策。" },
  ALREADY_DECIDED: { status: 409, message: "该提醒已有决策记录，不可修改。" },
} as const;

export async function POST(request: Request) {
  const startedAt = performance.now();
  const csrfErr = verifySameOrigin(request, startedAt);
  if (csrfErr) return csrfErr;
  const auth = await requireWorkspaceContext(startedAt);
  if (!auth.ok) return auth.response;
  const rateErr = await checkWriteRateLimit(auth.user.id, startedAt);
  if (rateErr) return rateErr;
  const parsed = await readValidatedBody(
    request,
    startedAt,
    DisciplineDecisionRequestSchema,
    "决策参数无效。",
  );
  if (!parsed.ok) return parsed.response;
  const result = await auth.withDb((tx) => recordDisciplineDecision(tx, auth.user.id, parsed.data));
  if (!result.ok) {
    const f = FAILURES[result.code];
    return jsonError(f.message, f.status, startedAt, result.code);
  }
  return jsonOk({ id: result.id, ...result.row, prefill: result.prefill }, startedAt, 201);
}

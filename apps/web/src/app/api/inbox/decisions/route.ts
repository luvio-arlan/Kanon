import { DisciplineDecisionRequestSchema } from "@kanon/core";
import { recordDisciplineDecision } from "@kanon/core/db";
import { requireWorkspaceContext } from "../../_lib/auth-session";
import { formatZodError, jsonError, jsonOk, readJsonBody } from "../../_lib/http";
import { verifySameOrigin } from "../../_lib/request-guards";

export const dynamic = "force-dynamic";

const FAILURES = {
  NOT_FOUND: { status: 404, message: "提醒不存在。" },
  NOT_ELIGIBLE: { status: 422, message: "该提醒无需决策。" },
  ALREADY_DECIDED: { status: 409, message: "该提醒已有决策记录，不可修改。" },
} as const;

/** WP3 decision loop: append-only 「已执行」/「忽略」 answer to one discipline alert. */
export async function POST(request: Request) {
  const startedAt = performance.now();
  const csrfErr = verifySameOrigin(request, startedAt);
  if (csrfErr) return csrfErr;
  const auth = await requireWorkspaceContext(startedAt);
  if (!auth.ok) return auth.response;
  const body = await readJsonBody(request, startedAt);
  if (!body.ok) return body.response;
  const parsed = DisciplineDecisionRequestSchema.safeParse(body.data);
  if (!parsed.success) {
    return jsonError(formatZodError(parsed.error, "决策参数无效。"), 400, startedAt, "INVALID");
  }
  const result = await auth.withDb((tx) => recordDisciplineDecision(tx, auth.user.id, parsed.data));
  if (!result.ok) {
    const f = FAILURES[result.code];
    return jsonError(f.message, f.status, startedAt, result.code);
  }
  return jsonOk({ id: result.id, ...result.row, prefill: result.prefill }, startedAt, 201);
}

import { EarningsDeltaPostRequestSchema } from "@kanon/core";
import {
  EarningsDeltaError,
  listEarningsDeltas,
  openOrUpdateEarningsDelta,
  signEarningsDelta,
} from "@kanon/core/db";
import { requireWorkspaceContext } from "../../../_lib/auth-session";
import { formatZodError, jsonError, jsonOk, readJsonBody } from "../../../_lib/http";
import { verifySameOrigin } from "../../../_lib/request-guards";
import { requireThesisAccess } from "../../../_lib/thesis-guard";

export const dynamic = "force-dynamic";

export async function GET(_request: Request, ctx: { params: Promise<{ id: string }> }) {
  const startedAt = performance.now();
  const auth = await requireWorkspaceContext(startedAt);
  if (!auth.ok) return auth.response;
  const { id } = await ctx.params;
  return auth.withDb(async (tx) => {
    const guard = await requireThesisAccess(tx, id, auth.user.id, "read", startedAt);
    if (!guard.ok) return guard.response;
    const deltas = await listEarningsDeltas(tx, id);
    return jsonOk({ deltas }, startedAt);
  });
}

export async function POST(request: Request, ctx: { params: Promise<{ id: string }> }) {
  const startedAt = performance.now();
  const csrfErr = verifySameOrigin(request, startedAt);
  if (csrfErr) return csrfErr;
  const auth = await requireWorkspaceContext(startedAt);
  if (!auth.ok) return auth.response;
  const { id } = await ctx.params;
  const body = await readJsonBody(request, startedAt);
  if (!body.ok) return body.response;
  const parsed = EarningsDeltaPostRequestSchema.safeParse(body.data);
  if (!parsed.success) {
    return jsonError(
      formatZodError(parsed.error, "财报变更单参数不合法。"),
      400,
      startedAt,
      "INVALID",
    );
  }
  const req = parsed.data;
  try {
    return await auth.withDb(async (tx) => {
      const guard = await requireThesisAccess(tx, id, auth.user.id, "write", startedAt);
      if (!guard.ok) return guard.response;
      if (req.op === "open_or_update") {
        const res = await openOrUpdateEarningsDelta(tx, {
          thesisId: id,
          userId: auth.user.id,
          input: req,
        });
        return jsonOk(
          { delta: res.delta, idempotentReplay: res.idempotentReplay },
          startedAt,
          res.created ? 201 : 200,
        );
      }
      const res = await signEarningsDelta(tx, {
        thesisId: id,
        userId: auth.user.id,
        input: req,
      });
      return jsonOk({ delta: res.delta, idempotentReplay: res.idempotentReplay }, startedAt, 200);
    });
  } catch (err) {
    if (err instanceof EarningsDeltaError) {
      return jsonError(err.message, err.status, startedAt, err.code);
    }
    return jsonError("财报变更单处理失败。", 500, startedAt, "EARNINGS_DELTA_FAILED");
  }
}

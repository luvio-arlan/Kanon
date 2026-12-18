import { UpdateThesisStepSchema } from "@kanon/core";
import {
  deleteThesis,
  getSecSnapshotForUser,
  getThesisById,
  listThesisRevisions,
  notifyLinkedDownstreamTheses,
  updateThesisStepChecked,
} from "@kanon/core/db";
import { NextResponse } from "next/server";
import { requireWorkspaceContext } from "../../_lib/auth-session";
import {
  apiHeaders,
  formatZodError,
  isUniqueConstraintError,
  jsonError,
  jsonOk,
  readJsonBody,
} from "../../_lib/http";
import { checkWriteRateLimit, verifySameOrigin } from "../../_lib/request-guards";
import { requireThesisAccess } from "../../_lib/thesis-guard";

export const dynamic = "force-dynamic";

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function GET(_request: Request, context: RouteContext) {
  const startedAt = performance.now();
  const auth = await requireWorkspaceContext(startedAt);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  return auth.withDb(async (tx) => {
    const guard = await requireThesisAccess(tx, id, auth.user.id, "read", startedAt);
    if (!guard.ok) return guard.response;
    const thesis = await getThesisById(tx, id, auth.user.id);
    if (!thesis) {
      return jsonError("未找到该研究标的。", 404, startedAt, "NOT_FOUND");
    }
    const [secSnapshot, revisions] = await Promise.all([
      getSecSnapshotForUser(tx, thesis.ticker, auth.user.id),
      listThesisRevisions(tx, id),
    ]);
    return jsonOk({ thesis, access: guard.access, secSnapshot, revisions }, startedAt);
  });
}

function extractExpectedUpdatedAt(raw: unknown): string | null {
  if (!raw || typeof raw !== "object") return null;
  const val = (raw as { expectedUpdatedAt?: unknown }).expectedUpdatedAt;
  return typeof val === "string" && val.length > 0 ? val : null;
}

function buildStepUpdateResponse(
  result: Awaited<ReturnType<typeof updateThesisStepChecked>>,
  startedAt: number,
) {
  if (result.kind === "not_found") {
    return jsonError("标的档案不存在。", 404, startedAt, "NOT_FOUND");
  }
  if (result.kind === "invalid_version") {
    return jsonError("无效的版本时间戳。", 400, startedAt, "INVALID_VERSION");
  }
  if (result.kind === "conflict") {
    return NextResponse.json(
      {
        error: "该档案已在其他标签页更新，请同步最新版本。",
        code: "CONFLICT",
        serverUpdatedAt: result.serverUpdatedAt,
      },
      { status: 409, headers: apiHeaders(startedAt) },
    );
  }
  return jsonOk({ thesis: result.thesis, revisions: result.revisions }, startedAt);
}

export async function PATCH(request: Request, context: RouteContext) {
  const startedAt = performance.now();
  const originErr = verifySameOrigin(request, startedAt);
  if (originErr) return originErr;
  const auth = await requireWorkspaceContext(startedAt);
  if (!auth.ok) return auth.response;
  const rateErr = await checkWriteRateLimit(auth.user.id, startedAt);
  if (rateErr) return rateErr;

  const { id } = await context.params;
  const body = await readJsonBody(request, startedAt);
  if (!body.ok) return body.response;
  const parsed = UpdateThesisStepSchema.safeParse(body.data);
  if (!parsed.success) {
    return jsonError(formatZodError(parsed.error, "更新参数校验失败。"), 400, startedAt, "INVALID");
  }

  try {
    return await auth.withDb(async (tx) => {
      const guard = await requireThesisAccess(tx, id, auth.user.id, "write", startedAt);
      if (!guard.ok) return guard.response;
      const result = await updateThesisStepChecked(
        tx,
        id,
        parsed.data,
        auth.user.id,
        extractExpectedUpdatedAt(body.data),
      );
      if (
        result.kind === "ok" &&
        (parsed.data.step === "valuation" || parsed.data.step === "hypotheses")
      ) {
        await notifyLinkedDownstreamTheses(tx, {
          sourceThesisId: id,
          actorUserId: auth.user.id,
          summary: result.revisions[0]?.summary ?? parsed.data.step,
        });
      }
      return buildStepUpdateResponse(result, startedAt);
    });
  } catch (err) {
    if (isUniqueConstraintError(err)) {
      return jsonError("记录标识冲突，请刷新后重试。", 409, startedAt, "CONFLICT");
    }
    throw err;
  }
}

export async function DELETE(request: Request, context: RouteContext) {
  const startedAt = performance.now();
  const originErr = verifySameOrigin(request, startedAt);
  if (originErr) return originErr;
  const auth = await requireWorkspaceContext(startedAt);
  if (!auth.ok) return auth.response;
  const rateErr = await checkWriteRateLimit(auth.user.id, startedAt);
  if (rateErr) return rateErr;

  const { id } = await context.params;
  return auth.withDb(async (tx) => {
    const guard = await requireThesisAccess(tx, id, auth.user.id, "delete", startedAt);
    if (!guard.ok) return guard.response;
    const deleted = await deleteThesis(tx, id, auth.user.id);
    if (!deleted) {
      return jsonError("标的档案不存在。", 404, startedAt, "NOT_FOUND");
    }
    return jsonOk({ ok: true }, startedAt);
  });
}

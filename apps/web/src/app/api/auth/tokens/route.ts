import {
  CreateApiTokenRequestSchema,
  CreateApiTokenResponseSchema,
  DeleteOkResponseSchema,
  ListApiTokensResponseSchema,
} from "@kanon/core";
import { createApiToken, listApiTokens, revokeApiToken } from "@kanon/core/db";
import { loadAccountPlan } from "../../_lib/account/account-plan";
import { requireWorkspaceContext } from "../../_lib/auth-session";
import { jsonError, jsonOk, readValidatedBody } from "../../_lib/http";
import {
  checkPrincipalRateLimit,
  checkWriteRateLimit,
  verifySameOrigin,
} from "../../_lib/request-guards";

export const dynamic = "force-dynamic";

const TOKEN_CREATE_POLICY = { bucket: "auth_tokens", maxRequests: 15, windowMs: 15 * 60 * 1000 };

export async function GET() {
  const startedAt = performance.now();
  const auth = await requireWorkspaceContext(startedAt);
  if (!auth.ok) return auth.response;

  const tokens = await auth.withDb((tx) => listApiTokens(tx, auth.user.id));
  return jsonOk(ListApiTokensResponseSchema.parse({ tokens }), startedAt);
}

export async function POST(request: Request) {
  const startedAt = performance.now();
  const originErr = verifySameOrigin(request, startedAt);
  if (originErr) return originErr;
  const auth = await requireWorkspaceContext(startedAt);
  if (!auth.ok) return auth.response;
  const rateErr = await checkPrincipalRateLimit(auth.user.id, TOKEN_CREATE_POLICY, startedAt);
  if (rateErr) return rateErr;

  const parsed = await readValidatedBody(
    request,
    startedAt,
    CreateApiTokenRequestSchema,
    "令牌参数不合法。",
  );
  if (!parsed.ok) return parsed.response;

  return auth.withDb(async (tx) => {
    const existing = await listApiTokens(tx, auth.user.id);
    const { entitlements } = await loadAccountPlan(tx, auth.user.id);
    if (existing.length >= entitlements.accessTokens) {
      return jsonError(
        `当前方案最多同时持有 ${entitlements.accessTokens} 个访问令牌，请先撤销旧令牌。`,
        400,
        startedAt,
        "LIMIT",
      );
    }
    const created = await createApiToken(tx, auth.user.id, parsed.data);
    return jsonOk(CreateApiTokenResponseSchema.parse(created), startedAt, 201);
  });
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
  if (!id) {
    return jsonError("请指定要撤销的令牌 ID。", 400, startedAt, "INVALID");
  }
  const deleted = await auth.withDb((tx) => revokeApiToken(tx, auth.user.id, id));
  if (!deleted) {
    return jsonError("未找到对应访问令牌。", 404, startedAt, "NOT_FOUND");
  }
  return jsonOk(DeleteOkResponseSchema.parse({ ok: true }), startedAt);
}

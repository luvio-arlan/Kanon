import { ChangePasswordRequestSchema, ChangePasswordResponseSchema } from "@kanon/core";
import { changeUserPassword } from "@kanon/core/db";
import {
  getRawSessionToken,
  requireWorkspaceContext,
  setSessionCookie,
} from "../../_lib/auth-session";
import { jsonError, jsonOk, readValidatedBody } from "../../_lib/http";
import { checkPrincipalRateLimit, verifySameOrigin } from "../../_lib/request-guards";

export const dynamic = "force-dynamic";

const PASSWORD_RATE_POLICY = { bucket: "auth_password", maxRequests: 10, windowMs: 15 * 60 * 1000 };

export async function POST(request: Request) {
  const startedAt = performance.now();
  const originErr = verifySameOrigin(request, startedAt);
  if (originErr) return originErr;
  const auth = await requireWorkspaceContext(startedAt);
  if (!auth.ok) return auth.response;
  const rateErr = await checkPrincipalRateLimit(auth.user.id, PASSWORD_RATE_POLICY, startedAt);
  if (rateErr) return rateErr;

  const parsed = await readValidatedBody(
    request,
    startedAt,
    ChangePasswordRequestSchema,
    "密码输入不合规。",
  );
  if (!parsed.ok) return parsed.response;

  const currentRawToken = await getRawSessionToken();
  const res = await auth.withDb((tx) =>
    changeUserPassword({
      db: tx,
      userId: auth.user.id,
      currentPassword: parsed.data.currentPassword,
      newPassword: parsed.data.newPassword,
      currentRawToken,
    }),
  );
  if (!res.ok) {
    return jsonError(res.error, 400, startedAt, "PASSWORD_CHANGE_REJECTED");
  }
  const response = jsonOk(
    ChangePasswordResponseSchema.parse({
      ok: true,
      revokedOtherSessions: res.revokedOtherSessions,
    }),
    startedAt,
  );
  setSessionCookie(response, res.sessionToken, res.expiresAt);
  return response;
}

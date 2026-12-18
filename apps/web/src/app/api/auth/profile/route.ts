import { UpdateProfileRequestSchema, UpdateProfileResponseSchema } from "@kanon/core";
import { updateUserProfile } from "@kanon/core/db";
import { requireWorkspaceContext } from "../../_lib/auth-session";
import { jsonError, jsonOk, readValidatedBody } from "../../_lib/http";
import { checkWriteRateLimit, verifySameOrigin } from "../../_lib/request-guards";

export const dynamic = "force-dynamic";

export async function PATCH(request: Request) {
  const startedAt = performance.now();
  const originErr = verifySameOrigin(request, startedAt);
  if (originErr) return originErr;
  const auth = await requireWorkspaceContext(startedAt);
  if (!auth.ok) return auth.response;
  const rateErr = await checkWriteRateLimit(auth.user.id, startedAt);
  if (rateErr) return rateErr;

  const parsed = await readValidatedBody(
    request,
    startedAt,
    UpdateProfileRequestSchema,
    "称呼格式无效。",
  );
  if (!parsed.ok) return parsed.response;

  const updated = await auth.withDb((tx) =>
    updateUserProfile(tx, auth.user.id, parsed.data.displayName),
  );
  if (!updated) {
    return jsonError("未找到账号记录。", 404, startedAt, "NOT_FOUND");
  }
  return jsonOk(UpdateProfileResponseSchema.parse({ user: updated }), startedAt);
}

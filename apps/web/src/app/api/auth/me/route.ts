import { AuthSessionResponseSchema, resolveSignupMode } from "@kanon/core";
import { getServerAuthContext } from "../../_lib/auth-session";
import { jsonOk } from "../../_lib/http";
import { checkPersistentRateLimit, checkReadRateLimit } from "../../_lib/request-guards";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const startedAt = performance.now();
  const ctx = await getServerAuthContext();
  const rateErr = ctx.user
    ? await checkReadRateLimit(ctx.user.id, "auth_me", startedAt, 120)
    : await checkPersistentRateLimit(
        request,
        { bucket: "read:auth_me_anonymous", maxRequests: 120, windowMs: 60_000 },
        startedAt,
      );
  if (rateErr) return rateErr;
  return jsonOk(
    AuthSessionResponseSchema.parse({
      ...ctx,
      inviteRequired: resolveSignupMode(process.env.KANON_SIGNUP_MODE) === "invite",
    }),
    startedAt,
  );
}

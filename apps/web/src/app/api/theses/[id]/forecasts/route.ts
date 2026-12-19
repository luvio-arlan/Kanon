import {
  calculateLogLoss,
  calculateMultiClassBrierScore,
  ForecastCreateRequestSchema,
  ForecastResolveRequestSchema,
} from "@kanon/core";
import {
  createImmutableForecast,
  ForecastPolicyError,
  listForecasts,
  resolveForecast,
} from "@kanon/core/db";
import { requireWorkspaceContext } from "../../../_lib/auth-session";
import {
  formatZodError,
  jsonError,
  jsonOk,
  jsonUnexpectedError,
  readJsonBody,
  readValidatedBody,
} from "../../../_lib/http";
import { checkWriteRateLimit, verifySameOrigin } from "../../../_lib/request-guards";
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
    const forecasts = await listForecasts(tx, auth.user.id, id);
    const resolved = forecasts
      .filter((f) => f.outcomeJson !== null)
      .map((f) => ({
        probabilities: f.probabilitiesJson,
        outcomeIndex: f.outcomeJson?.outcomeIndex ?? -1,
      }));
    return jsonOk(
      {
        forecasts,
        resolvedCount: resolved.length,
        brierScore: calculateMultiClassBrierScore(resolved),
        logLoss: calculateLogLoss(resolved),
      },
      startedAt,
    );
  });
}

export async function POST(request: Request, ctx: { params: Promise<{ id: string }> }) {
  const startedAt = performance.now();
  const csrfErr = verifySameOrigin(request, startedAt);
  if (csrfErr) return csrfErr;
  const auth = await requireWorkspaceContext(startedAt);
  if (!auth.ok) return auth.response;
  const rateErr = await checkWriteRateLimit(auth.user.id, startedAt);
  if (rateErr) return rateErr;
  const { id } = await ctx.params;
  const body = await readJsonBody(request, startedAt);
  if (!body.ok) return body.response;
  const parsed = ForecastCreateRequestSchema.safeParse(body.data);
  if (!parsed.success) {
    return jsonError(
      formatZodError(parsed.error, "请提供可证伪预测问题、未来到期日及合法概率分布。"),
      400,
      startedAt,
      "INVALID_FORECAST",
    );
  }
  try {
    return await auth.withDb(async (tx) => {
      const guard = await requireThesisAccess(tx, id, auth.user.id, "write", startedAt);
      if (!guard.ok) return guard.response;
      const forecast = await createImmutableForecast(tx, {
        userId: auth.user.id,
        thesisId: id,
        ...parsed.data,
      });
      return jsonOk({ forecast }, startedAt, 201);
    });
  } catch (err) {
    if (err instanceof ForecastPolicyError) return jsonError(err.message, 400, startedAt, err.code);
    return jsonUnexpectedError(err, startedAt, "/api/theses/[id]/forecasts");
  }
}

export async function PATCH(request: Request, ctx: { params: Promise<{ id: string }> }) {
  const startedAt = performance.now();
  const csrfErr = verifySameOrigin(request, startedAt);
  if (csrfErr) return csrfErr;
  const auth = await requireWorkspaceContext(startedAt);
  if (!auth.ok) return auth.response;
  const rateErr = await checkWriteRateLimit(auth.user.id, startedAt);
  if (rateErr) return rateErr;
  const { id } = await ctx.params;
  const parsed = await readValidatedBody(
    request,
    startedAt,
    ForecastResolveRequestSchema,
    "请提供有效 forecastId 与 outcomeIndex。",
  );
  if (!parsed.ok) return parsed.response;
  try {
    return await auth.withDb(async (tx) => {
      const guard = await requireThesisAccess(tx, id, auth.user.id, "write", startedAt);
      if (!guard.ok) return guard.response;
      const ok = await resolveForecast(tx, {
        userId: auth.user.id,
        thesisId: id,
        ...parsed.data,
      });
      if (!ok) {
        return jsonError(
          "该预测不存在或已结算，不可重复结算。",
          409,
          startedAt,
          "ALREADY_RESOLVED",
        );
      }
      return jsonOk({ ok: true }, startedAt);
    });
  } catch (err) {
    if (err instanceof ForecastPolicyError) return jsonError(err.message, 400, startedAt, err.code);
    return jsonUnexpectedError(err, startedAt, "/api/theses/[id]/forecasts");
  }
}

import { BacktestRunRequestSchema, runStrategyLab, strategyNeedsFundamentals } from "@kanon/core";
import {
  insertBacktestRun,
  listBacktestRuns,
  listExperimentTrialSharpes,
  newExperimentId,
} from "@kanon/core/db";
import { requireWorkspaceContext } from "../../_lib/auth-session";
import { formatZodError, jsonError, jsonOk, readJsonBody } from "../../_lib/http";
import { checkPrincipalRateLimit, verifySameOrigin } from "../../_lib/request-guards";
import { loadLabMarket } from "./lab-market";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const LAB_RATE_POLICY = { bucket: "lab_backtests", maxRequests: 30, windowMs: 10 * 60 * 1000 };

const FAILURES = {
  insufficient_bars: { code: "NO_PRICE_DATA", message: "该区间日线不足 60 个交易日。" },
  no_fundamentals: { code: "NO_FUNDAMENTALS", message: "该标的缺少可用的时点财报数据。" },
} as const;

/** WP5 Strategy Lab history: the signed-in tenant's most recent runs. */
export async function GET() {
  const startedAt = performance.now();
  const auth = await requireWorkspaceContext(startedAt);
  if (!auth.ok) return auth.response;
  const runs = await auth.withDb((tx) => listBacktestRuns(tx, auth.user.id));
  return jsonOk({ runs }, startedAt);
}

/** Runs one zero-leverage backtest (plus its 5×5 trial grid) and saves it to the experiment. */
export async function POST(request: Request) {
  const startedAt = performance.now();
  const csrfErr = verifySameOrigin(request, startedAt);
  if (csrfErr) return csrfErr;
  const auth = await requireWorkspaceContext(startedAt);
  if (!auth.ok) return auth.response;
  const rateErr = await checkPrincipalRateLimit(auth.user.id, LAB_RATE_POLICY, startedAt);
  if (rateErr) return rateErr;
  const body = await readJsonBody(request, startedAt);
  if (!body.ok) return body.response;
  const parsed = BacktestRunRequestSchema.safeParse(body.data);
  if (!parsed.success) {
    return jsonError(formatZodError(parsed.error, "回测配置无效。"), 400, startedAt, "INVALID");
  }
  const { config } = parsed.data;
  const experimentId = parsed.data.experimentId ?? newExperimentId();
  const needsFundamentals = strategyNeedsFundamentals(config.strategy);
  const loaded = await loadLabMarket(auth.withDb, config, needsFundamentals, startedAt);
  if (!loaded)
    return jsonError(FAILURES.insufficient_bars.message, 422, startedAt, "NO_PRICE_DATA");
  const prior = await auth.withDb((tx) =>
    listExperimentTrialSharpes(tx, auth.user.id, experimentId),
  );
  const outcome = runStrategyLab({ config, market: loaded.market, priorTrialSharpes: prior });
  if (!outcome.ok) {
    const f = FAILURES[outcome.reason];
    return jsonError(f.message, 422, startedAt, f.code);
  }
  const run = await auth.withDb((tx) =>
    insertBacktestRun(tx, {
      userId: auth.user.id,
      experimentId,
      config,
      result: outcome.result,
      priceSource: loaded.priceSource,
    }),
  );
  return jsonOk(run, startedAt, 201);
}

import crypto from "node:crypto";
import {
  claimDueJobs,
  completeJob,
  enqueueWatchlistJobs,
  evaluateAlertRules,
  failJobWithBackoff,
  getAlertEvalCursor,
  getCronHealth,
  getJobById,
  getJobQueueHealth,
  type QueuedJobRow,
  recordAppErrorEvent,
  recordTickCompleted,
  recordTickStarted,
  requeueJobForCursor,
  setAlertEvalCursor,
  skipJob,
} from "@kanon/core/db";
import { withSystemDb } from "../../../_lib/db-context";
import { generateRequestId, logStructuredApiEvent } from "../../../_lib/logger";
import {
  estimateJobCostMs,
  executeNonAlertJob,
  type JobRunner,
  NON_ALERT_JOB_KINDS,
} from "./job-handlers";

const ALERT_EVAL_BUDGET_MS = 15_000;
const DEFAULT_TICK_BUDGET_MS = 40_000;
const alertResult = (triggeredCount = 0, claimed = false, completed = false, failed = false) => ({
  triggeredCount,
  claimed,
  completed,
  failed,
});

function computeExcludedKindsForBudget(remainingMs: number): string[] {
  return [
    "evaluate_alerts",
    ...NON_ALERT_JOB_KINDS.filter((k) => estimateJobCostMs(k) > remainingMs),
  ];
}

/** Persists a job failure, THEN best-effort telemetry in a separate transaction (V2-3 / G39). */
async function recordJobFailure(params: {
  jobId: string;
  code: string;
  lockOwner?: string;
  startedAtPerf: number;
  err: unknown;
}) {
  const msg = params.err instanceof Error ? params.err.message : String(params.err);
  const requestId = generateRequestId();
  await withSystemDb(
    "cron_tick",
    (tx) => failJobWithBackoff(tx, params.jobId, msg, params.lockOwner),
    requestId,
  );
  await withSystemDb(
    "cron_tick",
    (tx) =>
      recordAppErrorEvent(tx, {
        source: "job",
        route: "/api/internal/jobs/tick",
        code: params.code,
        message: msg,
        requestId,
      }),
    requestId,
  ).catch(() => undefined);
  logStructuredApiEvent({
    level: "warn",
    requestId,
    route: "/api/internal/jobs/tick",
    status: 500,
    durationMs: Math.round(performance.now() - params.startedAtPerf),
    code: params.code,
    message: msg,
  });
}

async function runSingleJobWithDeadline(
  job: QueuedJobRow,
  workerId: string,
  startedAtPerf: number,
  remainingMs: number,
  runner: JobRunner,
): Promise<boolean> {
  const signal = AbortSignal.timeout(Math.max(1_000, Math.floor(remainingMs)));
  try {
    const outcome = await runner(job, signal);
    await withSystemDb("cron_tick", (tx) =>
      outcome === "done"
        ? completeJob(tx, job.id, workerId)
        : skipJob(tx, job.id, outcome.skipped, workerId),
    );
    return true;
  } catch (err) {
    await recordJobFailure({
      jobId: job.id,
      code: job.kind,
      lockOwner: workerId,
      startedAtPerf,
      err,
    });
    return false;
  }
}

async function drainSyncQueue(params: {
  workerId: string;
  startedAtPerf: number;
  budgetMs: number;
  runner: JobRunner;
}) {
  let [claimed, completed, failed] = [0, 0, 0];
  const deadline = params.startedAtPerf + params.budgetMs;
  while (true) {
    const remainingMs = deadline - performance.now();
    if (remainingMs < 1_000) break;
    const excludeKinds = computeExcludedKindsForBudget(remainingMs);
    if (excludeKinds.length >= NON_ALERT_JOB_KINDS.length + 1) break;
    const [job] = await withSystemDb("cron_tick", (tx) =>
      claimDueJobs(tx, { workerId: params.workerId, limit: 1, leaseSeconds: 120, excludeKinds }),
    );
    if (!job) break;
    claimed += 1;
    const ok = await runSingleJobWithDeadline(
      job,
      params.workerId,
      params.startedAtPerf,
      Math.max(1_000, deadline - performance.now()),
      params.runner,
    );
    if (ok) completed += 1;
    else failed += 1;
  }
  return { claimed, completed, failed };
}

async function executeClaimedAlertJob(
  alertJobId: string,
  workerId: string,
  day: string,
  budgetMs: number,
  startedAtPerf: number,
) {
  try {
    return await withSystemDb("cron_tick", async (tx) => {
      const cursor = await getAlertEvalCursor(tx, day);
      const summary = await evaluateAlertRules(tx, { budgetMs, afterRuleId: cursor });
      await setAlertEvalCursor(tx, day, summary.completed ? null : summary.nextCursor);
      if (!summary.completed) {
        await requeueJobForCursor(tx, alertJobId, workerId);
        return alertResult(summary.triggeredCount, true, false, false);
      }
      await completeJob(tx, alertJobId, workerId);
      return alertResult(summary.triggeredCount, true, true, false);
    });
  } catch (err) {
    await recordJobFailure({
      jobId: alertJobId,
      code: "evaluate_alerts",
      lockOwner: workerId,
      startedAtPerf,
      err,
    });
    return alertResult(0, true, false, true);
  }
}

async function runFinalAlertPhase(workerId: string, day: string, startedAtPerf: number) {
  const remainingBudgetMs = Math.min(
    ALERT_EVAL_BUDGET_MS,
    54_000 - (performance.now() - startedAtPerf),
  );
  if (remainingBudgetMs < 1_000) return alertResult();
  const [alertJob] = await withSystemDb("cron_tick", (tx) =>
    claimDueJobs(tx, { workerId, limit: 1, leaseSeconds: 60, onlyKinds: ["evaluate_alerts"] }),
  );
  if (alertJob)
    return executeClaimedAlertJob(alertJob.id, workerId, day, remainingBudgetMs, startedAtPerf);
  const existing = await withSystemDb("cron_tick", (tx) =>
    getJobById(tx, `evaluate_alerts:${day}`),
  );
  if (existing && existing.status !== "done") return alertResult();
  const triggeredCount = await withSystemDb("cron_tick", async (tx) => {
    const cursor = await getAlertEvalCursor(tx, day);
    const summary = await evaluateAlertRules(tx, {
      budgetMs: remainingBudgetMs,
      afterRuleId: cursor,
    });
    await setAlertEvalCursor(tx, day, summary.completed ? null : summary.nextCursor);
    return summary.triggeredCount;
  }).catch(() => 0);
  return alertResult(triggeredCount);
}

/** Executes the full heartbeat-bracketed cron tick cycle with per-job AbortSignal deadlines (U0-2). */
export async function runCronTick(options?: {
  budgetMs?: number;
  runner?: JobRunner;
  day?: string;
}) {
  const startedAtPerf = performance.now();
  const workerId = `tick_${crypto.randomUUID().slice(0, 8)}`;
  const day = options?.day ?? new Date().toISOString().slice(0, 10);
  const startedIso = await withSystemDb("cron_tick", (tx) => recordTickStarted(tx, { workerId }));
  const enqueued = await withSystemDb("cron_tick", (tx) => enqueueWatchlistJobs(tx, day));
  const syncStats = await drainSyncQueue({
    workerId,
    startedAtPerf,
    budgetMs: options?.budgetMs ?? DEFAULT_TICK_BUDGET_MS,
    runner: options?.runner ?? executeNonAlertJob,
  });
  const alertStats = await runFinalAlertPhase(workerId, day, startedAtPerf);
  const completed = syncStats.completed + (alertStats.completed ? 1 : 0);
  const failed = syncStats.failed + (alertStats.failed ? 1 : 0);
  const claimed = syncStats.claimed + (alertStats.claimed ? 1 : 0);
  await withSystemDb("cron_tick", (tx) =>
    recordTickCompleted(tx, { workerId, startedAt: startedIso, claimed, completed, failed }),
  );
  const { queueHealth, cron } = await withSystemDb("cron_tick", async (tx) => ({
    queueHealth: await getJobQueueHealth(tx),
    cron: await getCronHealth(tx),
  }));
  return {
    workerId,
    enqueued,
    claimed,
    completed,
    failed,
    alertsTriggered: alertStats.triggeredCount,
    queueHealth,
    cron,
  };
}

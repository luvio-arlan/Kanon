import crypto from "node:crypto";
import { and, asc, desc, eq } from "drizzle-orm";
import type { BacktestConfig, BacktestRun, BacktestRunSummary } from "../../../contracts/lab";
import type { StrategyLabResult } from "../../../math/backtest";
import type { KanonDb } from "../../bootstrap";
import { backtestRunsTable } from "../../schema";

export function newExperimentId(): string {
  return `exp_${crypto.randomUUID()}`;
}

/** Every trial Sharpe already spent in this experiment group (feeds the next run's DSR). */
export async function listExperimentTrialSharpes(
  db: KanonDb,
  userId: string,
  experimentId: string,
): Promise<number[]> {
  const rows = await db
    .select({ sharpes: backtestRunsTable.trialSharpes })
    .from(backtestRunsTable)
    .where(
      and(eq(backtestRunsTable.userId, userId), eq(backtestRunsTable.experimentId, experimentId)),
    )
    .orderBy(asc(backtestRunsTable.createdAt), asc(backtestRunsTable.id));
  return rows.flatMap((r) => r.sharpes);
}

type BacktestRunRow = typeof backtestRunsTable.$inferSelect;

function toRun(row: BacktestRunRow): BacktestRun {
  return {
    id: row.id,
    experimentId: row.experimentId,
    createdAt: row.createdAt.toISOString(),
    config: row.configJson,
    result: row.resultJson,
    priceSource: row.priceSource,
  };
}

export async function insertBacktestRun(
  db: KanonDb,
  input: {
    userId: string;
    experimentId: string;
    config: BacktestConfig;
    result: StrategyLabResult;
    priceSource: string;
  },
): Promise<BacktestRun> {
  const [row] = await db
    .insert(backtestRunsTable)
    .values({
      id: `bt_${crypto.randomUUID()}`,
      userId: input.userId,
      experimentId: input.experimentId,
      ticker: input.config.ticker,
      strategyKind: input.config.strategy.kind,
      configJson: input.config,
      resultJson: input.result,
      trialCount: input.result.honesty.runTrials,
      trialSharpes: input.result.trialSharpes,
      priceSource: input.priceSource,
    })
    .returning();
  if (!row) throw new Error("backtest_runs insert returned no row");
  return toRun(row);
}

/** Own run only: RLS scopes the tenant and the explicit `user_id` predicate defends in depth. */
export async function getBacktestRun(
  db: KanonDb,
  userId: string,
  id: string,
): Promise<BacktestRun | null> {
  const [row] = await db
    .select()
    .from(backtestRunsTable)
    .where(and(eq(backtestRunsTable.id, id), eq(backtestRunsTable.userId, userId)))
    .limit(1);
  return row ? toRun(row) : null;
}

export async function listBacktestRuns(
  db: KanonDb,
  userId: string,
  limit = 30,
): Promise<BacktestRunSummary[]> {
  const rows = await db
    .select()
    .from(backtestRunsTable)
    .where(eq(backtestRunsTable.userId, userId))
    .orderBy(desc(backtestRunsTable.createdAt), desc(backtestRunsTable.id))
    .limit(limit);
  return rows.map((r) => ({
    id: r.id,
    experimentId: r.experimentId,
    createdAt: r.createdAt.toISOString(),
    ticker: r.ticker,
    strategyKind: r.strategyKind,
    trialCount: r.trialCount,
    sharpe: r.resultJson.metrics.sharpe,
    deflatedSharpe: r.resultJson.honesty.deflated?.deflatedSharpe ?? null,
  }));
}

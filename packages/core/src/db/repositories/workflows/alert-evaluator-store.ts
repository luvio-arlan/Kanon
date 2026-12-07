import crypto from "node:crypto";
import { and, desc, eq, inArray, isNull } from "drizzle-orm";
import { todayIsoUtc } from "../../../contracts/workflow-contracts";
import type { KanonDb } from "../../bootstrap";
import { type AlertRuleKind, alertRulesTable } from "../../schema";
import { createDisciplineTickCache } from "../discipline/discipline-tick-context";
import {
  ALERT_RULE_PAGE_SIZE,
  type EvalTickCache,
  evaluateSingleRule,
  fetchAlertRuleBatch,
} from "./alert-evaluator-rules";

export interface AlertEvalSummary {
  evaluatedRules: number;
  triggeredCount: number;
  completed: boolean;
  nextCursor: string | null;
}

export interface AlertEvalOptions {
  now?: Date;
  budgetMs?: number;
  afterRuleId?: string | null;
  /** Evaluates only this tenant's rules (demo seeding); the cron tick leaves it unset. */
  userId?: string;
}

function isAlertBudgetExhausted(
  opts: AlertEvalOptions,
  evaluatedRules: number,
  startedAt: number,
): boolean {
  return (
    opts.budgetMs !== undefined &&
    evaluatedRules > 0 &&
    performance.now() - startedAt >= opts.budgetMs
  );
}

async function evaluateAlertBatch(params: {
  db: KanonDb;
  rules: Awaited<ReturnType<typeof fetchAlertRuleBatch>>;
  day: string;
  now: Date;
  cache: EvalTickCache;
  opts: AlertEvalOptions;
  startedAt: number;
  state: { evaluatedRules: number; triggeredCount: number; lastRuleId: string | null };
}): Promise<boolean> {
  for (const rule of params.rules) {
    if (isAlertBudgetExhausted(params.opts, params.state.evaluatedRules, params.startedAt)) {
      return false;
    }
    if (await evaluateSingleRule(params.db, rule, params.day, params.now, params.cache)) {
      params.state.triggeredCount += 1;
    }
    params.state.evaluatedRules += 1;
    params.state.lastRuleId = rule.id;
  }
  return true;
}

function createEvalTickCache(): EvalTickCache {
  return {
    securityByTicker: new Map(),
    priceByTicker: new Map(),
    bandByTicker: new Map(),
    thesisById: new Map(),
    discipline: createDisciplineTickCache(),
  };
}

/** Evaluates enabled alert rules in deterministic `id` order with per-ticker caching & time budget cursor. */
export async function evaluateAlertRules(
  db: KanonDb,
  nowOrOptions: Date | AlertEvalOptions = new Date(),
): Promise<AlertEvalSummary> {
  const opts: AlertEvalOptions =
    nowOrOptions instanceof Date ? { now: nowOrOptions } : nowOrOptions;
  const now = opts.now ?? new Date();
  const day = now.toISOString().slice(0, 10) || todayIsoUtc();
  const startedAt = performance.now();
  const cache = createEvalTickCache();
  const state = {
    evaluatedRules: 0,
    triggeredCount: 0,
    lastRuleId: opts.afterRuleId ?? null,
  };
  while (true) {
    const rules = await fetchAlertRuleBatch(db, state.lastRuleId, opts.userId);
    if (rules.length === 0) break;
    const finishedBatch = await evaluateAlertBatch({
      db,
      rules,
      day,
      now,
      cache,
      opts,
      startedAt,
      state,
    });
    if (!finishedBatch) {
      return {
        evaluatedRules: state.evaluatedRules,
        triggeredCount: state.triggeredCount,
        completed: false,
        nextCursor: state.lastRuleId,
      };
    }
    if (rules.length < ALERT_RULE_PAGE_SIZE) break;
  }
  return {
    evaluatedRules: state.evaluatedRules,
    triggeredCount: state.triggeredCount,
    completed: true,
    nextCursor: null,
  };
}

export async function upsertAlertRule(
  db: KanonDb,
  input: {
    userId: string;
    thesisId?: string | null;
    kind: AlertRuleKind;
    configJson: Record<string, unknown>;
    enabled?: boolean;
  },
) {
  const thesisId = input.thesisId ?? null;
  const enabled = input.enabled ?? true;
  const existingCond = and(
    eq(alertRulesTable.userId, input.userId),
    thesisId ? eq(alertRulesTable.thesisId, thesisId) : isNull(alertRulesTable.thesisId),
    eq(alertRulesTable.kind, input.kind),
  );
  const [existing] = await db
    .select({ id: alertRulesTable.id })
    .from(alertRulesTable)
    .where(existingCond)
    .limit(1);
  if (existing) {
    await db
      .update(alertRulesTable)
      .set({ configJson: input.configJson, enabled })
      .where(and(eq(alertRulesTable.id, existing.id), eq(alertRulesTable.userId, input.userId)));
    return existing.id;
  }
  const id = `rule_${crypto.randomUUID()}`;
  const row = {
    id,
    userId: input.userId,
    thesisId,
    kind: input.kind,
    configJson: input.configJson,
    enabled,
  };
  await db.insert(alertRulesTable).values(row).onConflictDoNothing();
  return id;
}

export async function listAlertRules(db: KanonDb, userId: string) {
  return db
    .select()
    .from(alertRulesTable)
    .where(eq(alertRulesTable.userId, userId))
    .orderBy(desc(alertRulesTable.createdAt));
}

export async function listEnabledForm8kAlertRecipients(
  db: KanonDb,
  thesisIds: readonly string[],
): Promise<Array<{ userId: string; thesisId: string }>> {
  if (thesisIds.length === 0) return [];
  const rows = await db
    .select({ userId: alertRulesTable.userId, thesisId: alertRulesTable.thesisId })
    .from(alertRulesTable)
    .where(
      and(
        eq(alertRulesTable.kind, "form8k_redflag"),
        eq(alertRulesTable.enabled, true),
        inArray(alertRulesTable.thesisId, [...thesisIds]),
      ),
    );
  return rows.filter((r): r is { userId: string; thesisId: string } => Boolean(r.thesisId));
}

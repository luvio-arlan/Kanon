import { and, eq } from "drizzle-orm";
import {
  DISCIPLINE_RULE_KINDS,
  type DisciplineRuleKind,
} from "../../../contracts/discipline/discipline-contracts";
import {
  applyDailyGate,
  type DisciplineMark,
  type DisciplineSignal,
  evaluateIrrLadderEntry,
  evaluateKpiFalsified,
  evaluatePositionLimit,
  evaluateReviewOverdue,
  parseDisciplineMarks,
  quietSignal,
  REVIEW_OVERDUE_DEFAULT_GRACE_DAYS,
} from "../../../math/discipline";
import type { ThesisDetail } from "../../../schemas/research";
import type { KanonDb } from "../../bootstrap";
import { alertRulesTable } from "../../schema";
import { createInboxItem } from "../workflows/inbox-and-forecasts-store";
import {
  type DisciplineTickCache,
  loadLastReviewDate,
  loadPositionWeightPct,
  loadSecForUser,
  resolveRuleTheses,
} from "./discipline-tick-context";

type AlertRuleRow = typeof alertRulesTable.$inferSelect;

export interface DisciplineEvalDeps {
  cache: DisciplineTickCache;
  /** Latest close (warehouse bar, else thesis price) — shared with the legacy price rules' cache. */
  resolvePrice: (thesis: ThesisDetail) => Promise<number>;
}

interface SignalParams {
  db: KanonDb;
  rule: AlertRuleRow;
  thesis: ThesisDetail;
  day: string;
  previousKey: string | null;
  deps: DisciplineEvalDeps;
}

export function isDisciplineRuleKind(kind: string): kind is DisciplineRuleKind {
  return (DISCIPLINE_RULE_KINDS as readonly string[]).includes(kind);
}

function graceDaysOf(rule: AlertRuleRow): number {
  const raw = Number(rule.configJson.graceDays);
  return Number.isInteger(raw) && raw >= 1 && raw <= 120 ? raw : REVIEW_OVERDUE_DEFAULT_GRACE_DAYS;
}

async function secSignal(p: SignalParams): Promise<DisciplineSignal> {
  const sec = await loadSecForUser(p.db, p.rule.userId, p.thesis.ticker, p.deps.cache);
  if (!sec) return quietSignal(p.previousKey);
  if (p.rule.kind === "kpi_falsified") {
    return evaluateKpiFalsified({
      ticker: p.thesis.ticker,
      hypotheses: p.thesis.hypotheses,
      annuals: sec.annuals,
      quarterlies: sec.quarterlies,
      previousKey: p.previousKey,
    });
  }
  return evaluateReviewOverdue({
    ticker: p.thesis.ticker,
    filings: sec.filings,
    lastReviewDate: await loadLastReviewDate(p.db, p.thesis.id),
    today: p.day,
    graceDays: graceDaysOf(p.rule),
    previousKey: p.previousKey,
  });
}

async function computeSignal(p: SignalParams): Promise<DisciplineSignal> {
  if (p.rule.kind === "irr_ladder_entry") {
    return evaluateIrrLadderEntry({
      ticker: p.thesis.ticker,
      summary: p.thesis.valuation,
      price: await p.deps.resolvePrice(p.thesis),
      previousKey: p.previousKey,
    });
  }
  if (p.rule.kind === "position_limit_breach") {
    const weightPct = await loadPositionWeightPct(
      p.db,
      { userId: p.rule.userId, ticker: p.thesis.ticker, day: p.day },
      p.deps.cache,
    );
    return evaluatePositionLimit({
      ticker: p.thesis.ticker,
      weightPct,
      limitPct: p.thesis.targetMaxWeightPct,
      previousKey: p.previousKey,
    });
  }
  return secSignal(p);
}

/**
 * Evaluates one WP3 rule across its target theses. Each (rule, thesis) fires at most once per UTC day
 * (`applyDailyGate`, backed by the `inbox_items` dedupe index on `alert:<rule>:<thesis>:<day>`).
 */
export async function evalDisciplineRule(
  db: KanonDb,
  rule: AlertRuleRow,
  day: string,
  now: Date,
  deps: DisciplineEvalDeps,
): Promise<boolean> {
  const theses = await resolveRuleTheses(db, rule, deps.cache);
  const prevMarks = parseDisciplineMarks(rule.lastState);
  const nextMarks: Record<string, DisciplineMark> = {};
  let fired = false;
  for (const thesis of theses) {
    const prev = prevMarks[thesis.id];
    const signal = await computeSignal({
      db,
      rule,
      thesis,
      day,
      previousKey: prev?.key ?? null,
      deps,
    });
    const gate = applyDailyGate(prev, signal, day);
    nextMarks[thesis.id] = gate.next;
    if (!gate.fire) continue;
    await createInboxItem(db, {
      userId: rule.userId,
      thesisId: thesis.id,
      kind: rule.kind,
      severity: signal.severity,
      title: signal.title,
      body: signal.body,
      sourceUrl: `alert:${rule.id}:${thesis.id}:${day}`,
    });
    fired = true;
  }
  await db
    .update(alertRulesTable)
    .set({ lastState: JSON.stringify(nextMarks), ...(fired ? { lastTriggeredAt: now } : {}) })
    .where(and(eq(alertRulesTable.id, rule.id), eq(alertRulesTable.userId, rule.userId)));
  return fired;
}

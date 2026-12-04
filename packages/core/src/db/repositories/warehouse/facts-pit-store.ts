import { and, asc, eq, lte, sql } from "drizzle-orm";
import type { FinancialFactDuration } from "../../../contracts/financial-concepts";
import { roundTo } from "../../../math/valuation-scenarios";
import type { KanonDb } from "../../bootstrap";
import { corporateActionsTable, financialFactsTable } from "../../schema";
import {
  evaluateFactRestatements,
  type FactRestatement,
  isSplitSensitiveConcept,
  type PitFinancialFact,
  type UpsertFinancialFactInput,
} from "./facts-pit-types";

export type {
  FactRestatement,
  PitFinancialFact,
  UpsertFinancialFactInput,
} from "./facts-pit-types";

const FACT_UPSERT_CHUNK_SIZE = 500;

async function recomputeLatestFlagsForSecurities(db: KanonDb, securityIds: readonly string[]) {
  for (const securityId of securityIds) {
    await db.execute(sql`
      WITH ranked AS (
        SELECT id,
               ROW_NUMBER() OVER (
                 PARTITION BY security_id, concept, period_end, COALESCE(period_start, ''), duration
                 ORDER BY filed_at DESC, id DESC
               ) AS rn
        FROM financial_facts
        WHERE security_id = ${securityId}
      )
      UPDATE financial_facts f
      SET is_latest_for_period = (r.rn = 1)
      FROM ranked r
      WHERE f.id = r.id
        AND f.security_id = ${securityId}
        AND f.is_latest_for_period IS DISTINCT FROM (r.rn = 1)
    `);
  }
}

export async function upsertFinancialFacts(
  db: KanonDb,
  facts: readonly UpsertFinancialFactInput[],
): Promise<number> {
  if (facts.length === 0) return 0;
  const deduped = new Map<string, UpsertFinancialFactInput>();
  const touchedSecurities = new Set<string>();
  for (const f of facts) {
    deduped.set(f.id, f);
    touchedSecurities.add(f.securityId);
  }
  const rows = [...deduped.values()].map((f) => ({
    id: f.id,
    securityId: f.securityId,
    accession: f.accession,
    concept: f.concept,
    xbrlTag: f.xbrlTag,
    taxonomy: f.taxonomy ?? "us-gaap",
    periodStart: f.periodStart ?? null,
    periodEnd: f.periodEnd,
    duration: f.duration,
    fiscalYear: f.fiscalYear ?? null,
    fiscalPeriod: f.fiscalPeriod ?? null,
    value: f.value,
    unit: f.unit ?? "USD",
    currency: f.currency ?? "USD",
    dimensions: f.dimensions ?? {},
    filedAt: f.filedAt,
    isLatestForPeriod: false,
  }));
  for (let i = 0; i < rows.length; i += FACT_UPSERT_CHUNK_SIZE) {
    const chunk = rows.slice(i, i + FACT_UPSERT_CHUNK_SIZE);
    await db
      .insert(financialFactsTable)
      .values(chunk)
      .onConflictDoUpdate({
        target: financialFactsTable.id,
        set: {
          value: sql`excluded.value`,
          filedAt: sql`excluded.filed_at`,
          xbrlTag: sql`excluded.xbrl_tag`,
        },
      });
  }
  await recomputeLatestFlagsForSecurities(db, [...touchedSecurities]);
  return rows.length;
}

interface PitHistoryQuery {
  securityId: string;
  concept: string;
  asOfDate?: string;
  duration?: FinancialFactDuration;
}

export async function listPitFactHistory(
  db: KanonDb,
  params: PitHistoryQuery,
): Promise<PitFinancialFact[]> {
  const conds = [
    eq(financialFactsTable.securityId, params.securityId),
    eq(financialFactsTable.concept, params.concept),
  ];
  if (params.asOfDate !== undefined) conds.push(lte(financialFactsTable.filedAt, params.asOfDate));
  if (params.duration) conds.push(eq(financialFactsTable.duration, params.duration));
  return db
    .select()
    .from(financialFactsTable)
    .where(and(...conds))
    .orderBy(
      asc(financialFactsTable.periodEnd),
      asc(financialFactsTable.filedAt),
      asc(financialFactsTable.id),
    );
}

export async function getFactsAsOf(db: KanonDb, params: PitHistoryQuery & { asOfDate: string }) {
  const rows = await listPitFactHistory(db, params);
  const latestByPeriod = new Map<string, PitFinancialFact>();
  for (const row of rows) {
    latestByPeriod.set(`${row.periodEnd}|${row.periodStart ?? ""}|${row.duration}`, row);
  }
  return [...latestByPeriod.values()];
}

/** Detects restatements (> `thresholdPct`, default 0.5%) grouped by `(periodEnd, periodStart, duration)` with split normalization. */
export async function detectFactRestatements(
  db: KanonDb,
  params: {
    securityId: string;
    concept: string;
    thresholdPct?: number;
    includeSplitRecasts?: boolean;
  },
): Promise<FactRestatement[]> {
  const needsSplits = isSplitSensitiveConcept(params.concept);
  const [rows, splitRows] = await Promise.all([
    db
      .select()
      .from(financialFactsTable)
      .where(
        and(
          eq(financialFactsTable.securityId, params.securityId),
          eq(financialFactsTable.concept, params.concept),
        ),
      )
      .orderBy(
        asc(financialFactsTable.periodEnd),
        asc(financialFactsTable.filedAt),
        asc(financialFactsTable.id),
      ),
    needsSplits
      ? db
          .select({ exDate: corporateActionsTable.exDate, ratio: corporateActionsTable.ratio })
          .from(corporateActionsTable)
          .where(
            and(
              eq(corporateActionsTable.securityId, params.securityId),
              eq(corporateActionsTable.kind, "split"),
            ),
          )
      : Promise.resolve([]),
  ]);
  const splits = splitRows.flatMap((s) =>
    typeof s.ratio === "number" && s.ratio > 0 ? [{ exDate: s.exDate, ratio: s.ratio }] : [],
  );
  return evaluateFactRestatements({
    concept: params.concept,
    rows,
    splits,
    thresholdPct: params.thresholdPct ?? 0.5,
    includeSplitRecasts: params.includeSplitRecasts ?? false,
  });
}

/** Derives standalone Q4 flow metric from 10-K full-year minus 9M YTD (3Q cumulative). */
export function deriveQ4FromAnnualAndYtd(params: {
  annualValue: number;
  nineMonthYtdValue: number;
}): number {
  return roundTo(params.annualValue - params.nineMonthYtdValue, 6);
}

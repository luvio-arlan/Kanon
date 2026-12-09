import { and, desc, eq, inArray, sql } from "drizzle-orm";
import type { KanonDb } from "../../bootstrap";
import { filingsTable } from "../../schema";
import type { UpsertFilingInput } from "./facts-pit-types";

export const PERIODIC_FORMS = ["10-K", "10-K/A", "20-F", "20-F/A", "10-Q", "10-Q/A"] as const;
export type PeriodicForm = (typeof PERIODIC_FORMS)[number];
export type StoredFilingRow = typeof filingsTable.$inferSelect;

export async function upsertFiling(db: KanonDb, input: UpsertFilingInput): Promise<void> {
  await db
    .insert(filingsTable)
    .values({
      accession: input.accession,
      securityId: input.securityId,
      cik: input.cik,
      form: input.form,
      filedAt: input.filedAt,
      periodEnd: input.periodEnd ?? null,
      fiscalYear: input.fiscalYear ?? null,
      fiscalPeriod: input.fiscalPeriod ?? null,
      items: input.items ?? [],
      primaryDocUrl: input.primaryDocUrl,
      amendsAccession: input.amendsAccession ?? null,
      parseStatus: input.parseStatus ?? "parsed",
    })
    .onConflictDoUpdate({
      target: filingsTable.accession,
      set: {
        primaryDocUrl: sql`CASE WHEN ${filingsTable.primaryDocUrl} LIKE '%/' AND EXCLUDED.primary_doc_url NOT LIKE '%/' THEN EXCLUDED.primary_doc_url ELSE ${filingsTable.primaryDocUrl} END`,
        fiscalYear: sql`COALESCE(${filingsTable.fiscalYear}, EXCLUDED.fiscal_year)`,
        fiscalPeriod: sql`COALESCE(${filingsTable.fiscalPeriod}, EXCLUDED.fiscal_period)`,
        periodEnd: sql`COALESCE(${filingsTable.periodEnd}, EXCLUDED.period_end)`,
        items: sql`CASE WHEN jsonb_array_length(EXCLUDED.items) > 0 THEN EXCLUDED.items ELSE ${filingsTable.items} END`,
        parseStatus: input.parseStatus ?? "parsed",
        amendsAccession: sql`COALESCE(EXCLUDED.amends_accession, ${filingsTable.amendsAccession})`,
      },
    });
}

export async function updateFilingPrimaryDocUrl(
  db: KanonDb,
  accession: string,
  primaryDocUrl: string,
): Promise<void> {
  if (!primaryDocUrl || primaryDocUrl.endsWith("/")) return;
  await db.update(filingsTable).set({ primaryDocUrl }).where(eq(filingsTable.accession, accession));
}

export async function listPeriodicFilingsBySecurity(
  db: KanonDb,
  securityId: string,
  options?: { forms?: readonly PeriodicForm[]; limit?: number },
): Promise<StoredFilingRow[]> {
  const forms = options?.forms?.length ? [...options.forms] : [...PERIODIC_FORMS];
  const limit = Math.max(1, Math.min(100, options?.limit ?? 24));
  return db
    .select()
    .from(filingsTable)
    .where(and(eq(filingsTable.securityId, securityId), inArray(filingsTable.form, forms)))
    .orderBy(desc(filingsTable.filedAt))
    .limit(limit);
}

export function selectPrimaryPeriodicFiling<
  T extends { accession: string; form: string; periodEnd: string | null },
>(filings: readonly T[], requestedAccession?: string | null): T | null {
  if (requestedAccession) {
    const exact = filings.find((f) => f.accession === requestedAccession);
    if (exact) return exact;
  }
  const latest = filings[0];
  if (!latest) return null;
  if (!latest.form.toUpperCase().endsWith("/A")) return latest;
  const base = latest.form.toUpperCase().replace(/\/A$/, "");
  const originalSamePeriod = filings.find(
    (f) =>
      f.form.toUpperCase() === base &&
      latest.periodEnd !== null &&
      f.periodEnd === latest.periodEnd,
  );
  if (originalSamePeriod) return originalSamePeriod;
  return filings.find((f) => !f.form.toUpperCase().endsWith("/A")) ?? latest;
}

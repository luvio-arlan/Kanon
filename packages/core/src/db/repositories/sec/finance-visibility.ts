import { and, eq, or, sql } from "drizzle-orm";
import type { SecAnnualFinancial } from "../../../schemas/research";
import type { KanonDb } from "../../client";
import {
  intakeCandidatesTable as candidates,
  intakeDocumentsTable as docs,
  thesesTable,
} from "../../schema";

export async function attachIntakePrivacy(
  db: KanonDb,
  userId: string,
  ticker: string,
  annuals: SecAnnualFinancial[],
) {
  if (annuals.every((a) => a.localOnly)) return annuals;
  const prefix = `sec_override:${ticker}:`;
  const restricted = await db
    .select({ ref: candidates.adoptedRefId })
    .from(candidates)
    .innerJoin(
      docs,
      and(eq(candidates.documentId, docs.id), eq(candidates.thesisId, docs.thesisId)),
    )
    .innerJoin(thesesTable, eq(candidates.thesisId, thesesTable.id))
    .where(
      and(
        eq(thesesTable.userId, userId),
        eq(candidates.status, "adopted"),
        eq(candidates.adoptedTarget, "manual_financial"),
        sql`starts_with(${candidates.adoptedRefId}, ${prefix})`,
        or(eq(docs.authorized, false), eq(docs.llmOutboundAllowed, false)),
      ),
    );
  if (!restricted.length) return annuals;
  const years = new Set(restricted.map((r) => r.ref?.slice(prefix.length).split(":")[0]));
  return annuals.map((row) =>
    years.has(row.fiscalYear) ? { ...row, localOnly: true as const } : row,
  );
}

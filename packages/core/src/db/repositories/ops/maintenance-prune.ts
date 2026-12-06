import { lt, sql } from "drizzle-orm";
import type { KanonDb } from "../../bootstrap";
import { sessionsTable } from "../../schema";
import { pruneExpiredRateLimits } from "../security/rate-limit-store";
import { SYSTEM_META_JOB_KINDS } from "../warehouse/job-queue-helpers";

function countReturnedRows(res: unknown): number {
  const rows = Array.isArray(res) ? res : ((res as { rows?: unknown[] }).rows ?? []);
  return rows.length;
}

async function pruneOldJobs(db: KanonDb, now: Date): Promise<number> {
  const sevenDaysAgo = new Date(now.getTime() - 7 * 86_400_000).toISOString();
  const thirtyDaysAgo = new Date(now.getTime() - 30 * 86_400_000).toISOString();
  const metaKinds = sql.join(
    SYSTEM_META_JOB_KINDS.map((k) => sql`${k}`),
    sql`, `,
  );
  const res = await db.execute(sql`
    DELETE FROM jobs WHERE id IN (
      SELECT id FROM jobs
      WHERE kind NOT IN (${metaKinds})
        AND (
          (status IN ('done', 'skipped') AND created_at < ${sevenDaysAgo}::timestamptz)
          OR (status = 'failed' AND created_at < ${thirtyDaysAgo}::timestamptz)
        )
      LIMIT 2000
    ) RETURNING id
  `);
  return countReturnedRows(res);
}

/**
 * Bounded periodic maintenance pruning for operational & cache tables (W3):
 * keeps Neon storage well below quota without starving user requests.
 */
export async function runDatabaseMaintenancePrune(db: KanonDb, now = new Date()) {
  const oneHourAgo = new Date(now.getTime() - 3_600_000);
  const thirtyDaysAgo = new Date(now.getTime() - 30 * 86_400_000).toISOString();
  const ninetyDaysAgo = new Date(now.getTime() - 90 * 86_400_000).toISOString();
  const [jobsDeleted, , sessRes, lockRes, docRes, agentRes] = await Promise.all([
    pruneOldJobs(db, now),
    pruneExpiredRateLimits(db, oneHourAgo, 2000),
    db.delete(sessionsTable).where(lt(sessionsTable.expiresAt, now)).returning(),
    db.execute(
      sql`DELETE FROM login_lockouts WHERE updated_at < ${thirtyDaysAgo}::timestamptz RETURNING account_key`,
    ),
    db.execute(
      sql`DELETE FROM sec_filing_documents_cache WHERE fetched_at < ${ninetyDaysAgo}::timestamptz RETURNING accession_number`,
    ),
    db.execute(sql`
      DELETE FROM agent_runs WHERE id IN (
        SELECT id FROM (
          SELECT id, ROW_NUMBER() OVER (PARTITION BY thesis_id ORDER BY created_at DESC) AS rn
          FROM agent_runs
        ) ranked WHERE rn > 10
      ) RETURNING id
    `),
  ]);
  return {
    jobsDeleted,
    sessionsDeleted: sessRes.length,
    lockoutsDeleted: countReturnedRows(lockRes),
    filingDocsDeleted: countReturnedRows(docRes),
    agentRunsDeleted: countReturnedRows(agentRes),
  };
}

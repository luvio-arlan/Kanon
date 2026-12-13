import crypto from "node:crypto";
import { sql } from "drizzle-orm";
import type { KanonDb } from "../../bootstrap";
import { aiUsageTable } from "../../schema";

export const HOSTED_AI_RESERVATION = "hosted-reserved";
const RESERVATION_TTL_MINUTES = 15;
const reservationLive = sql`created_at > now() - make_interval(mins => ${RESERVATION_TTL_MINUTES})`;

interface AiUsageRecord {
  userId: string;
  thesisId?: string | null;
  route: string;
  provider: string;
  model: string;
  promptTokens: number;
  completionTokens: number;
  costUsd: number;
  keySource: "byok" | "hosted";
}

function firstRow<T>(res: unknown): T | undefined {
  const rows = Array.isArray(res) ? res : (res as { rows?: unknown[] }).rows;
  return rows?.[0] as T | undefined;
}

export async function countHostedAiCallsToday(db: KanonDb, userId: string): Promise<number> {
  const startOfDay = `${new Date().toISOString().slice(0, 10)}T00:00:00.000Z`;
  const res = await db.execute(sql`
    SELECT COUNT(*)::int AS n FROM ai_usage
    WHERE user_id = ${userId} AND key_source = 'hosted'
      AND provider <> 'grounded-local'
      AND created_at >= ${startOfDay}::timestamptz
      AND (provider <> ${HOSTED_AI_RESERVATION} OR ${reservationLive})
  `);
  return Number(firstRow<{ n?: unknown }>(res)?.n ?? 0);
}

export async function reserveHostedAiCall(
  db: KanonDb,
  params: { userId: string; route: string; dailyLimit: number },
): Promise<boolean> {
  await db.execute(
    sql`SELECT pg_advisory_xact_lock(hashtext(${`hosted_ai_quota:${params.userId}`}))`,
  );
  await db.execute(sql`
    DELETE FROM ai_usage
    WHERE user_id = ${params.userId} AND provider = ${HOSTED_AI_RESERVATION}
      AND NOT (${reservationLive})
  `);
  if ((await countHostedAiCallsToday(db, params.userId)) >= params.dailyLimit) return false;
  await db.insert(aiUsageTable).values({
    id: `aiu_${crypto.randomUUID()}`,
    userId: params.userId,
    route: params.route,
    provider: HOSTED_AI_RESERVATION,
    model: HOSTED_AI_RESERVATION,
    keySource: "hosted",
  });
  return true;
}

function claimReservationSql(userId: string) {
  return sql`
    SELECT id FROM ai_usage
    WHERE user_id = ${userId} AND provider = ${HOSTED_AI_RESERVATION} AND ${reservationLive}
    ORDER BY created_at ASC
    LIMIT 1
    FOR UPDATE SKIP LOCKED
  `;
}

export async function releaseHostedAiReservation(db: KanonDb, userId: string): Promise<void> {
  await db.execute(sql`DELETE FROM ai_usage WHERE id = (${claimReservationSql(userId)})`);
}

export async function recordAiUsage(db: KanonDb, input: AiUsageRecord): Promise<void> {
  const values = {
    thesisId: input.thesisId ?? null,
    route: input.route,
    provider: input.provider,
    model: input.model,
    promptTokens: Math.max(0, Math.round(input.promptTokens)),
    completionTokens: Math.max(0, Math.round(input.completionTokens)),
    costUsd: Math.max(0, input.costUsd),
  };
  if (input.keySource === "hosted") {
    const claimed = await db.execute(sql`
      UPDATE ai_usage SET
        thesis_id = ${values.thesisId}, route = ${values.route},
        provider = ${values.provider}, model = ${values.model},
        prompt_tokens = ${values.promptTokens}, completion_tokens = ${values.completionTokens},
        cost_usd = ${values.costUsd}
      WHERE id = (${claimReservationSql(input.userId)})
      RETURNING id
    `);
    if (firstRow(claimed)) return;
  }
  await db.insert(aiUsageTable).values({
    ...values,
    id: `aiu_${crypto.randomUUID()}`,
    userId: input.userId,
    keySource: input.keySource,
  });
}

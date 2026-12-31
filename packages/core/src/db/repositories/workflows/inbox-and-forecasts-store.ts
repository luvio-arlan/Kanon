import crypto from "node:crypto";
import { and, desc, eq, isNull, sql } from "drizzle-orm";
import { IsoCalendarDateSchema, todayIsoUtc } from "../../../contracts/workflow-contracts";
import type { KanonDb } from "../../bootstrap";
import {
  type ForecastKind,
  forecastsTable,
  type InboxSeverity,
  inboxItemsTable,
} from "../../schema";

export {
  buildCatalystIcsFeed,
  buildCatalystIcsFeedForUser,
  hasCalendarToken,
  issueCalendarToken,
  resolveCalendarTokenUserId,
} from "./calendar-feed-store";

interface InboxInput {
  userId: string;
  thesisId?: string | null;
  kind: string;
  severity?: InboxSeverity;
  title: string;
  body: string;
  sourceUrl?: string | null;
}

async function insertInboxRows(db: KanonDb, inputs: readonly InboxInput[]): Promise<string[]> {
  if (inputs.length === 0) return [];
  const now = new Date();
  const ids: string[] = [];
  for (let i = 0; i < inputs.length; i += 500) {
    const rows = inputs.slice(i, i + 500).map((input) => {
      const id = `ibx_${crypto.randomUUID()}`;
      ids.push(id);
      return {
        id,
        userId: input.userId,
        thesisId: input.thesisId ?? null,
        kind: input.kind,
        severity: input.severity ?? "info",
        title: input.title.trim(),
        body: input.body.trim(),
        sourceUrl: input.sourceUrl ?? null,
        createdAt: now,
      };
    });
    await db.insert(inboxItemsTable).values(rows).onConflictDoNothing();
  }
  return ids;
}

export async function createInboxItemsBatch(
  db: KanonDb,
  inputs: readonly InboxInput[],
): Promise<number> {
  const ids = await insertInboxRows(db, inputs);
  return ids.length;
}

export async function createInboxItem(db: KanonDb, input: InboxInput): Promise<string> {
  const [id] = await insertInboxRows(db, [input]);
  return id ?? "";
}

export async function countUnreadInboxItems(db: KanonDb, userId: string): Promise<number> {
  const [row] = await db
    .select({ count: sql<number>`COUNT(*)::int` })
    .from(inboxItemsTable)
    .where(and(eq(inboxItemsTable.userId, userId), isNull(inboxItemsTable.readAt)));
  return Number(row?.count ?? 0);
}

export async function listInboxItems(db: KanonDb, userId: string, limit = 50) {
  return db
    .select()
    .from(inboxItemsTable)
    .where(eq(inboxItemsTable.userId, userId))
    .orderBy(desc(inboxItemsTable.createdAt))
    .limit(limit);
}

export async function markInboxItemRead(
  db: KanonDb,
  userId: string,
  itemId: string,
): Promise<boolean> {
  const updated = await db
    .update(inboxItemsTable)
    .set({ readAt: new Date() })
    .where(and(eq(inboxItemsTable.id, itemId), eq(inboxItemsTable.userId, userId)))
    .returning();
  return updated.length > 0;
}

export async function markAllInboxItemsRead(db: KanonDb, userId: string): Promise<number> {
  const updated = await db
    .update(inboxItemsTable)
    .set({ readAt: new Date() })
    .where(and(eq(inboxItemsTable.userId, userId), isNull(inboxItemsTable.readAt)))
    .returning();
  return updated.length;
}

export class ForecastPolicyError extends Error {
  readonly code: string;

  constructor(code: string, message: string) {
    super(message);
    this.name = "ForecastPolicyError";
    this.code = code;
  }
}

type CreateForecastInput = {
  userId: string;
  thesisId: string;
  hypothesisId?: string | null;
  question: string;
  forecastKind?: ForecastKind;
  probabilities: number[];
  resolveBy: string;
};

export async function createImmutableForecast(db: KanonDb, input: CreateForecastInput) {
  const allBounded = input.probabilities.every((p) => Number.isFinite(p) && p >= 0 && p <= 1);
  const sum = input.probabilities.reduce((a, b) => a + b, 0);
  if (input.probabilities.length < 2 || !allBounded || Math.abs(sum - 1) > 0.02) {
    throw new ForecastPolicyError(
      "INVALID_FORECAST",
      "预测单项概率须在 0–1 之间且之和等于 1.0（误差 ≤ 2%）。",
    );
  }
  if (
    !IsoCalendarDateSchema.safeParse(input.resolveBy).success ||
    input.resolveBy <= todayIsoUtc()
  ) {
    throw new ForecastPolicyError("INVALID_FORECAST", "到期日期必须晚于今天，禁止事后补录预测。");
  }
  const id = `fc_${crypto.randomUUID()}`;
  const lockedAt = new Date();
  const question = input.question.trim();
  const canonical = JSON.stringify({
    id,
    thesisId: input.thesisId,
    question,
    probabilities: input.probabilities,
    resolveBy: input.resolveBy,
    lockedAt: lockedAt.toISOString(),
  });
  const lockedHash = crypto.createHash("sha256").update(canonical).digest("hex");
  const values = {
    id,
    userId: input.userId,
    thesisId: input.thesisId,
    hypothesisId: input.hypothesisId ?? null,
    question,
    forecastKind: input.forecastKind ?? "binary",
    probabilitiesJson: input.probabilities,
    resolveBy: input.resolveBy,
    lockedAt,
    lockedHash,
  };
  await db.insert(forecastsTable).values(values);
  return { id, lockedHash, lockedAt: lockedAt.toISOString() };
}

export async function resolveForecast(
  db: KanonDb,
  input: {
    userId: string;
    thesisId?: string;
    forecastId: string;
    outcomeIndex: number;
    note?: string;
  },
): Promise<boolean> {
  const baseCond = input.thesisId
    ? and(
        eq(forecastsTable.id, input.forecastId),
        eq(forecastsTable.userId, input.userId),
        eq(forecastsTable.thesisId, input.thesisId),
      )
    : and(eq(forecastsTable.id, input.forecastId), eq(forecastsTable.userId, input.userId));
  const [row] = await db.select().from(forecastsTable).where(baseCond).limit(1);
  if (!row || row.resolvedAt !== null) return false;
  if (
    !Number.isInteger(input.outcomeIndex) ||
    input.outcomeIndex < 0 ||
    input.outcomeIndex >= row.probabilitiesJson.length
  ) {
    throw new ForecastPolicyError("INVALID_OUTCOME", "outcomeIndex 超出预测选项范围。");
  }
  const updated = await db
    .update(forecastsTable)
    .set({
      resolvedAt: new Date(),
      outcomeJson: { outcomeIndex: input.outcomeIndex, note: input.note?.trim() },
    })
    .where(
      and(baseCond, eq(forecastsTable.userId, input.userId), isNull(forecastsTable.resolvedAt)),
    )
    .returning();
  return updated.length > 0;
}

export async function listForecasts(db: KanonDb, userId: string, thesisId?: string) {
  const cond = thesisId
    ? and(eq(forecastsTable.userId, userId), eq(forecastsTable.thesisId, thesisId))
    : eq(forecastsTable.userId, userId);
  return db.select().from(forecastsTable).where(cond).orderBy(desc(forecastsTable.lockedAt));
}

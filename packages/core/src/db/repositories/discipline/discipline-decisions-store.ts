import crypto from "node:crypto";
import { and, eq, inArray } from "drizzle-orm";
import {
  type DisciplineDecisionRequest,
  type DisciplineDecisionRow,
  isDecisionEligibleKind,
  type LedgerPrefill,
} from "../../../contracts/discipline/discipline-contracts";
import type { KanonDb } from "../../bootstrap";
import { disciplineDecisionsTable, inboxItemsTable, thesesTable } from "../../schema";
import { markInboxItemRead } from "../workflows/inbox-and-forecasts-store";

/** Only rules whose discipline itself names the trade direction prefill the ledger action. */
const PREFILL_ACTION: Readonly<Record<string, LedgerPrefill["action"]>> = {
  irr_ladder_entry: "buy",
  position_limit_breach: "sell",
};

export type RecordDisciplineDecisionResult =
  | { ok: true; id: string; row: DisciplineDecisionRow; prefill: LedgerPrefill | null }
  | { ok: false; code: "NOT_FOUND" | "NOT_ELIGIBLE" | "ALREADY_DECIDED" };

async function loadThesisFacts(db: KanonDb, thesisId: string | null) {
  if (!thesisId) return null;
  const [row] = await db
    .select({ ticker: thesesTable.ticker, currentPrice: thesesTable.currentPrice })
    .from(thesesTable)
    .where(eq(thesesTable.id, thesisId))
    .limit(1);
  return row ?? null;
}

/**
 * Appends the tenant's answer to one discipline alert. One decision per alert (unique index); the row
 * can never be edited or removed afterwards (0051 trigger + insert-only RLS).
 */
export async function recordDisciplineDecision(
  db: KanonDb,
  userId: string,
  input: DisciplineDecisionRequest,
): Promise<RecordDisciplineDecisionResult> {
  const [item] = await db
    .select()
    .from(inboxItemsTable)
    .where(and(eq(inboxItemsTable.id, input.inboxItemId), eq(inboxItemsTable.userId, userId)))
    .limit(1);
  if (!item) return { ok: false, code: "NOT_FOUND" };
  if (!isDecisionEligibleKind(item.kind)) return { ok: false, code: "NOT_ELIGIBLE" };
  const thesis = await loadThesisFacts(db, item.thesisId);
  const id = `dd_${crypto.randomUUID()}`;
  const createdAt = new Date();
  const reason = input.decision === "dismissed" ? input.reason : "";
  const inserted = await db
    .insert(disciplineDecisionsTable)
    .values({
      id,
      userId,
      inboxItemId: item.id,
      ruleKind: item.kind,
      thesisId: item.thesisId,
      ticker: thesis?.ticker ?? null,
      alertTitle: item.title,
      decision: input.decision,
      reason,
      priceAtDecision: thesis?.currentPrice ?? null,
      createdAt,
    })
    .onConflictDoNothing()
    .returning();
  if (inserted.length === 0) return { ok: false, code: "ALREADY_DECIDED" };
  await markInboxItemRead(db, userId, item.id);
  const prefill =
    input.decision === "executed" && thesis
      ? {
          ticker: thesis.ticker,
          thesisId: item.thesisId,
          action: PREFILL_ACTION[item.kind] ?? null,
        }
      : null;
  return {
    ok: true,
    id,
    row: { decision: input.decision, reason, createdAt: createdAt.toISOString() },
    prefill,
  };
}

export async function listDisciplineDecisionsForItems(
  db: KanonDb,
  userId: string,
  inboxItemIds: readonly string[],
): Promise<Map<string, DisciplineDecisionRow>> {
  if (inboxItemIds.length === 0) return new Map();
  const rows = await db
    .select()
    .from(disciplineDecisionsTable)
    .where(
      and(
        eq(disciplineDecisionsTable.userId, userId),
        inArray(disciplineDecisionsTable.inboxItemId, [...inboxItemIds]),
      ),
    );
  return new Map(
    rows.map((r) => [
      r.inboxItemId,
      { decision: r.decision, reason: r.reason, createdAt: r.createdAt.toISOString() },
    ]),
  );
}

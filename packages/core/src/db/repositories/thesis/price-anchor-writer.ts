import { and, asc, eq, inArray } from "drizzle-orm";
import { roundTo } from "../../../math/valuation-scenarios";
import type { UpdateThesisStepInput } from "../../../schemas/research";
import type { KanonDb } from "../../client";
import { thesesTable } from "../../schema";

export async function writePriceAnchorStep(
  tx: KanonDb,
  thesisId: string,
  parsed: Extract<UpdateThesisStepInput, { step: "price_anchor" }>,
  now: Date,
): Promise<string> {
  const price = roundTo(parsed.currentPrice, 2);
  await tx
    .update(thesesTable)
    .set({
      currentPrice: price,
      priceAsOf: now,
      lastReviewedLabel: "刚刚校准 · 现价锚点",
      updatedAt: now,
    })
    .where(eq(thesesTable.id, thesisId));

  return `快速校准当前参考价至 ${price.toFixed(2)}`;
}

export interface PriceAnchorUpdate {
  thesisId: string;
  currentPrice: number;
  label: string;
  expectedUpdatedAt: string;
}

export async function applyAnchorWritesInTx(
  tx: KanonDb,
  userId: string,
  updates: readonly PriceAnchorUpdate[],
) {
  const byId = new Map(updates.map((u) => [u.thesisId, u]));
  const owned = await tx
    .select({ id: thesesTable.id, updatedAt: thesesTable.updatedAt })
    .from(thesesTable)
    .where(
      and(
        eq(thesesTable.userId, userId),
        eq(thesesTable.status, "active"),
        inArray(thesesTable.id, [...byId.keys()]),
      ),
    )
    .orderBy(asc(thesesTable.id))
    .for("update");
  const applied: string[] = [];
  for (const row of owned) {
    const edit = byId.get(row.id);
    if (!edit || row.updatedAt.toISOString() !== edit.expectedUpdatedAt) continue;
    const now = new Date(Math.max(Date.now(), row.updatedAt.getTime() + 1));
    await writePriceAnchorStep(
      tx,
      row.id,
      { step: "price_anchor", currentPrice: edit.currentPrice, label: edit.label },
      now,
    );
    applied.push(row.id);
  }
  return applied;
}

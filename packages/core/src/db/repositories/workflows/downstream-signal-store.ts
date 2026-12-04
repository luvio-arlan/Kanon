import { and, eq, inArray, ne } from "drizzle-orm";
import { todayIsoUtc } from "../../../contracts/workflow-contracts";
import type { KanonDb } from "../../client";
import { crossChecksTable as checks, inboxItemsTable, thesesTable as theses } from "../../schema";
import { assertThesisAccess } from "../thesis/thesis-lookups";
import { createInboxItem } from "./inbox-and-forecasts-store";

function findOwnedDownstreamTargets(tx: KanonDb, sourceThesisId: string, actorUserId: string) {
  return tx
    .selectDistinct({ id: theses.id, ticker: theses.ticker })
    .from(checks)
    .innerJoin(theses, eq(checks.thesisId, theses.id))
    .where(
      and(
        eq(checks.linkedThesisId, sourceThesisId),
        eq(theses.userId, actorUserId),
        ne(theses.id, sourceThesisId),
      ),
    )
    .orderBy(theses.id);
}

export async function notifyLinkedDownstreamTheses(
  tx: KanonDb,
  params: { sourceThesisId: string; actorUserId: string; summary: string },
) {
  const { sourceThesisId, actorUserId, summary } = params;
  if (!(await assertThesisAccess(tx, sourceThesisId, actorUserId, "read"))) {
    return { notifiedThesisIds: [], insertedCount: 0 };
  }
  const [source] = await tx
    .select({ id: theses.id, ticker: theses.ticker, companyName: theses.companyName })
    .from(theses)
    .where(eq(theses.id, sourceThesisId));
  if (!source) return { notifiedThesisIds: [], insertedCount: 0 };
  const targets = await findOwnedDownstreamTargets(tx, sourceThesisId, actorUserId);
  if (targets.length === 0) return { notifiedThesisIds: [], insertedCount: 0 };
  const day = todayIsoUtc();
  const ids = [];
  for (const downstream of targets) {
    ids.push(
      await createInboxItem(tx, {
        userId: actorUserId,
        thesisId: downstream.id,
        kind: "upstream_thesis_signal",
        severity: "warn",
        title: `上游关联标的输入可能变化 · ${source.ticker} → ${downstream.ticker}`,
        body: `${source.companyName}（${source.ticker}）近期更新：${summary.trim()}。请复核 ${downstream.ticker} 的关联假设与估值输入。`,
        sourceUrl: `upstream-signal:${sourceThesisId}:${downstream.id}:${day}`,
      }),
    );
  }
  // createInboxItem returns its candidate ID even when the daily unique key suppressed the insert.
  const inserted = await tx
    .select({ thesisId: inboxItemsTable.thesisId })
    .from(inboxItemsTable)
    .where(inArray(inboxItemsTable.id, ids))
    .orderBy(inboxItemsTable.thesisId);
  return {
    notifiedThesisIds: inserted.flatMap((row) => row.thesisId ?? []),
    insertedCount: inserted.length,
  };
}

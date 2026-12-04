import { eq } from "drizzle-orm";
import { expect, it } from "vitest";
import { DEFAULT_WORKSPACE_USER_ID as actorUserId } from "../../../contracts/auth-contracts";
import { createMemoryKanonDb } from "../../client";
import { crossChecksTable, inboxItemsTable, thesesTable } from "../../schema";
import { getThesisById } from "../thesis-queries";
import { notifyLinkedDownstreamTheses } from "./downstream-signal-store";

it("notifies each owned downstream once per UTC day and leaves its research intact", async () => {
  const { db, close } = await createMemoryKanonDb();
  try {
    const sourceThesisId = "thesis-nvda";
    const downstream = "thesis-mu";
    const [other] = await db.select().from(thesesTable).where(eq(thesesTable.id, downstream));
    if (!other) throw new Error("missing seed thesis");
    await db
      .insert(thesesTable)
      .values({ ...other, id: "other", ticker: "OTHER", userId: "other-user" });
    for (const thesisId of [sourceThesisId, downstream, downstream, "other"]) {
      await db.insert(crossChecksTable).values({
        id: crypto.randomUUID(),
        thesisId,
        linkedThesisId: sourceThesisId,
        peerCompany: "source",
        peerRole: "upstream",
        topic: "demand",
        sourceAnchor: "report",
        statement: "decreasing",
        takeaway: "review",
      });
    }
    const before = await getThesisById(db, downstream, actorUserId);
    const send = () =>
      notifyLinkedDownstreamTheses(db, { sourceThesisId, actorUserId, summary: " revised " });
    expect(await send()).toEqual({ notifiedThesisIds: [downstream], insertedCount: 1 });
    expect(await send()).toEqual({ notifiedThesisIds: [], insertedCount: 0 });
    const rows = await db
      .select()
      .from(inboxItemsTable)
      .where(eq(inboxItemsTable.kind, "upstream_thesis_signal"));
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      thesisId: downstream,
      userId: actorUserId,
      severity: "warn",
      body: expect.stringContaining("：revised。"),
    });
    expect(await getThesisById(db, downstream, actorUserId)).toEqual(before);
  } finally {
    await close();
  }
});

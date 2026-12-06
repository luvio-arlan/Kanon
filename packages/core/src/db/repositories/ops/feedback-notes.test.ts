import { eq, sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { FeedbackContext } from "../../../contracts/ops/feedback-contracts";
import { createMemoryKanonDb, type KanonDb } from "../../client";
import { feedbackNotesTable } from "../../schema";
import { registerUser } from "../auth-store";
import { withSystemContext, withTenantContext } from "../security/tenant-context";
import {
  createFeedbackNote,
  listOpenFeedbackNotes,
  renderFeedbackMarkdown,
} from "./feedback-notes-store";

const CTX: FeedbackContext = {
  thesisId: "th_feedback_0001",
  step: 4,
  buildId: "abc12345",
  viewport: { width: 1440, height: 900 },
};

describe("WP2 friction log (feedback_notes)", () => {
  let db: KanonDb;
  let close: () => Promise<void>;
  let userA: string;
  let userB: string;

  async function register(phone: string, displayName: string) {
    const res = await withSystemContext(db, "auth_bootstrap", (tx) =>
      registerUser(tx, {
        phone,
        password: "Password123!",
        confirmPassword: "Password123!",
        displayName,
        seedStarterWorkspace: false,
      }),
    );
    return res.user.id;
  }

  beforeAll(async () => {
    const mem = await createMemoryKanonDb({ enforceRls: true });
    db = mem.db;
    close = mem.close;
    userA = await register("+8613800005001", "FrictionA");
    userB = await register("+8613800005002", "FrictionB");
  });

  afterAll(async () => {
    await close();
  });

  function write(userId: string, route: string, body: string, context = CTX) {
    return withTenantContext(db, userId, (tx) =>
      createFeedbackNote(tx, { userId, route, body, context }),
    );
  }

  it("lets a tenant read and write only their own notes", async () => {
    const noteA = await write(userA, "/thesis/th_feedback_0001", "估值表切换卡顿");
    await write(userB, "/", "搜索框没有清除按钮");

    const seenByA = await withTenantContext(db, userA, (tx) =>
      tx.select().from(feedbackNotesTable),
    );
    expect(seenByA.map((n) => n.userId)).toEqual([userA]);
    expect(seenByA[0]?.route).toBe("/thesis/[id]");
    expect(seenByA[0]?.contextJson).toEqual(CTX);

    const seenByB = await withTenantContext(db, userB, (tx) =>
      tx.select().from(feedbackNotesTable).where(eq(feedbackNotesTable.id, noteA.id)),
    );
    expect(seenByB).toHaveLength(0);

    const tamperedCount = await withTenantContext(db, userB, async (tx) => {
      const res = await tx
        .update(feedbackNotesTable)
        .set({ body: "篡改" })
        .where(eq(feedbackNotesTable.id, noteA.id))
        .returning();
      return res.length;
    });
    expect(tamperedCount).toBe(0);
  });

  it("rejects a note written on behalf of another user", async () => {
    await expect(
      withTenantContext(db, userB, (tx) =>
        createFeedbackNote(tx, { userId: userA, route: "/", body: "冒名", context: CTX }),
      ),
    ).rejects.toThrow();
  });

  it("rejects bodies above 4 KB and unknown statuses at the database", async () => {
    await expect(write(userA, "/", "记".repeat(1366))).rejects.toThrow();
    await expect(
      withTenantContext(db, userA, async (tx) => {
        await tx.execute(sql`UPDATE feedback_notes SET status = 'later' WHERE user_id = ${userA}`);
      }),
    ).rejects.toThrow();
  });

  it("exports open notes across tenants grouped by route, with context", async () => {
    await write(userA, "/thesis/th_feedback_0002?step=2", "Step 2 阈值输入框太窄", {
      ...CTX,
      thesisId: "th_feedback_0002",
      step: 2,
    });
    await withSystemContext(db, "feedback_export", async (tx) => {
      await tx
        .update(feedbackNotesTable)
        .set({ status: "fixed" })
        .where(eq(feedbackNotesTable.route, "/"));
    });

    const notes = await withSystemContext(db, "feedback_export", listOpenFeedbackNotes);
    expect(notes.map((n) => n.route)).toEqual(["/thesis/[id]", "/thesis/[id]"]);
    expect(notes[0]?.author).toBe("FrictionA");

    const md = renderFeedbackMarkdown(notes, new Date("2026-12-07T00:00:00Z"));
    expect(md).toContain("2 条 · 1 个路由");
    expect(md).toContain("## `/thesis/[id]` · 2");
    expect(md).toContain("标的 `th_feedback_0002` · Step 2 · 构建 `abc12345` · 视口 1440×900");
    expect(md).toContain("  > 估值表切换卡顿");
    expect(md).not.toContain("搜索框没有清除按钮");

    const tenantView = await withTenantContext(db, userB, listOpenFeedbackNotes);
    expect(tenantView).toHaveLength(0);
  });
});

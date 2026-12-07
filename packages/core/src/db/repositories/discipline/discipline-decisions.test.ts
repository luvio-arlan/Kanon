import { eq, sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { DisciplineDecisionRequestSchema } from "../../../contracts/discipline/discipline-contracts";
import { createMemoryKanonDb, type KanonDb } from "../../client";
import { disciplineDecisionsTable, inboxItemsTable, thesesTable } from "../../schema";
import { registerUser } from "../auth-store";
import { withSystemContext, withTenantContext } from "../security/tenant-context";
import { createInboxItem } from "../workflows/inbox-and-forecasts-store";
import {
  listDisciplineDecisionsForItems,
  recordDisciplineDecision,
} from "./discipline-decisions-store";

describe("WP3 discipline_decisions (append-only decision loop)", () => {
  let db: KanonDb;
  let close: () => Promise<void>;
  let userA: string;
  let userB: string;
  let thesisA: { id: string; ticker: string };

  async function register(phone: string, displayName: string, seed: boolean) {
    const res = await withSystemContext(db, "auth_bootstrap", (tx) =>
      registerUser(tx, {
        phone,
        password: "Password123!",
        confirmPassword: "Password123!",
        displayName,
        seedStarterWorkspace: seed,
      }),
    );
    return res.user.id;
  }

  const alert = (userId: string, kind: string, thesisId: string | null = null) =>
    withTenantContext(db, userId, (tx) =>
      createInboxItem(tx, { userId, thesisId, kind, title: `${kind} 事实`, body: "事实" }),
    );

  const decide = (userId: string, body: unknown) =>
    withTenantContext(db, userId, (tx) =>
      recordDisciplineDecision(tx, userId, DisciplineDecisionRequestSchema.parse(body)),
    );

  beforeAll(async () => {
    const mem = await createMemoryKanonDb({ enforceRls: true });
    db = mem.db;
    close = mem.close;
    userA = await register("+8613800006001", "DisciplineA", true);
    userB = await register("+8613800006002", "DisciplineB", false);
    const [row] = await withTenantContext(db, userA, (tx) =>
      tx
        .select({ id: thesesTable.id, ticker: thesesTable.ticker })
        .from(thesesTable)
        .where(eq(thesesTable.userId, userA))
        .limit(1),
    );
    if (!row) throw new Error("starter workspace has no thesis");
    thesisA = row;
  });

  afterAll(async () => {
    await close();
  });

  it("requires a reason to dismiss, at the contract and at the database", async () => {
    const noReason = { inboxItemId: "ibx_x", decision: "dismissed", reason: "  " };
    expect(DisciplineDecisionRequestSchema.safeParse(noReason).success).toBe(false);
    const itemId = await alert(userA, "kpi_falsified");
    await expect(
      withTenantContext(db, userA, async (tx) => {
        await tx.insert(disciplineDecisionsTable).values({
          id: "dd_raw_no_reason",
          userId: userA,
          inboxItemId: itemId,
          ruleKind: "kpi_falsified",
          alertTitle: "raw",
          decision: "dismissed",
          reason: "",
        });
      }),
    ).rejects.toThrow();
    const res = await decide(userA, {
      inboxItemId: itemId,
      decision: "dismissed",
      reason: "一次性费用拖累毛利",
    });
    expect(res).toMatchObject({ ok: true, row: { decision: "dismissed" }, prefill: null });
  });

  it("「已执行」 returns a ledger prefill, marks the alert read, and answers only once", async () => {
    const itemId = await alert(userA, "irr_ladder_entry", thesisA.id);
    const res = await decide(userA, { inboxItemId: itemId, decision: "executed" });
    expect(res).toMatchObject({
      ok: true,
      prefill: { ticker: thesisA.ticker, thesisId: thesisA.id, action: "buy" },
    });
    const [item] = await withTenantContext(db, userA, (tx) =>
      tx.select().from(inboxItemsTable).where(eq(inboxItemsTable.id, itemId)),
    );
    expect(item?.readAt).not.toBeNull();
    const again = await decide(userA, {
      inboxItemId: itemId,
      decision: "dismissed",
      reason: "改主意",
    });
    expect(again).toEqual({ ok: false, code: "ALREADY_DECIDED" });
  });

  it("isolates tenants and only accepts discipline alerts", async () => {
    const itemA = await alert(userA, "position_limit_breach", thesisA.id);
    expect(await decide(userB, { inboxItemId: itemA, decision: "executed" })).toEqual({
      ok: false,
      code: "NOT_FOUND",
    });
    const forecast = await alert(userA, "forecast_due");
    expect(await decide(userA, { inboxItemId: forecast, decision: "executed" })).toEqual({
      ok: false,
      code: "NOT_ELIGIBLE",
    });
    await decide(userA, { inboxItemId: itemA, decision: "executed" });
    const seenByB = await withTenantContext(db, userB, (tx) =>
      tx.select().from(disciplineDecisionsTable),
    );
    expect(seenByB).toHaveLength(0);
    const mineA = await withTenantContext(db, userA, (tx) =>
      listDisciplineDecisionsForItems(tx, userA, [itemA]),
    );
    expect(mineA.get(itemA)?.decision).toBe("executed");
    await expect(
      withTenantContext(db, userB, async (tx) => {
        await tx.insert(disciplineDecisionsTable).values({
          id: "dd_impersonated",
          userId: userA,
          inboxItemId: itemA,
          ruleKind: "position_limit_breach",
          alertTitle: "冒名",
          decision: "executed",
        });
      }),
    ).rejects.toThrow();
  });

  it("can never be modified or removed — not by the tenant, not in system context", async () => {
    const itemId = await alert(userA, "review_overdue", thesisA.id);
    await decide(userA, { inboxItemId: itemId, decision: "dismissed", reason: "已口头复盘" });
    const original = await withTenantContext(db, userA, (tx) =>
      tx
        .select()
        .from(disciplineDecisionsTable)
        .where(eq(disciplineDecisionsTable.inboxItemId, itemId)),
    );
    expect(original).toHaveLength(1);
    const rowId = original[0]?.id ?? "";

    const tenantUpdate = await withTenantContext(db, userA, (tx) =>
      tx
        .update(disciplineDecisionsTable)
        .set({ decision: "executed", reason: "" })
        .where(eq(disciplineDecisionsTable.id, rowId))
        .returning(),
    );
    expect(tenantUpdate).toHaveLength(0);
    const tenantDelete = await withTenantContext(db, userA, (tx) =>
      tx.delete(disciplineDecisionsTable).where(eq(disciplineDecisionsTable.id, rowId)).returning(),
    );
    expect(tenantDelete).toHaveLength(0);

    const systemTouched = await withSystemContext(db, "cron_tick", async (tx) => {
      const upd = await tx
        .update(disciplineDecisionsTable)
        .set({ reason: "篡改" })
        .where(eq(disciplineDecisionsTable.id, rowId))
        .returning();
      const del = await tx
        .delete(disciplineDecisionsTable)
        .where(eq(disciplineDecisionsTable.id, rowId))
        .returning();
      return upd.length + del.length;
    });
    expect(systemTouched).toBe(0);

    // Table owner / BYPASSRLS (the migration role) skips RLS entirely — the 0051 trigger still refuses.
    const asOwner = async (stmt: ReturnType<typeof sql>) => {
      try {
        await db.transaction(async (tx) => {
          await tx.execute(sql`SET LOCAL ROLE NONE`);
          await tx.execute(stmt);
        });
        return "applied";
      } catch (err) {
        const cause = err instanceof Error ? (err.cause as Error | undefined) : undefined;
        return cause?.message ?? String(err);
      }
    };
    const IMMUTABLE = "Table discipline_decisions is immutable / append-only";
    expect(
      await asOwner(sql`UPDATE discipline_decisions SET reason = '篡改' WHERE id = ${rowId}`),
    ).toBe(IMMUTABLE);
    expect(await asOwner(sql`DELETE FROM discipline_decisions WHERE id = ${rowId}`)).toBe(
      IMMUTABLE,
    );
    expect(await asOwner(sql`TRUNCATE discipline_decisions`)).toBe(IMMUTABLE);

    const after = await withTenantContext(db, userA, (tx) =>
      tx.select().from(disciplineDecisionsTable).where(eq(disciplineDecisionsTable.id, rowId)),
    );
    expect(after).toEqual(original);
  });
});

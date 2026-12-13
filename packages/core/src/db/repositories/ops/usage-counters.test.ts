import { sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { normalizeUsageName } from "../../../contracts/ops/usage-contracts";
import { createMemoryKanonDb, type KanonDb } from "../../client";
import { usageCountersTable } from "../../schema";
import { registerUser } from "../auth-store";
import { withSystemContext, withTenantContext } from "../security/tenant-context";
import {
  listUsageSummary,
  mergeUsageEvents,
  recordUsageEvents,
  renderUsageMarkdown,
} from "./usage-counters-store";

const DAY_ONE = new Date("2026-12-10T08:00:00Z");
const DAY_TWO = new Date("2026-12-11T08:00:00Z");

describe("normalizeUsageName", () => {
  it("templates ids, keeps a valid step and drops other query keys", () => {
    expect(normalizeUsageName("view", "/thesis/th_abc123?step=3&x=1")).toBe("/thesis/[id]?step=3");
    expect(normalizeUsageName("view", "/thesis/th_abc123/present")).toBe("/thesis/[id]/present");
    expect(normalizeUsageName("view", "/thesis/th_abc123?step=9")).toBe("/thesis/[id]");
    expect(normalizeUsageName("view", "/lab")).toBe("/lab");
  });

  it("templates per-record ids in action names and rejects markup", () => {
    expect(normalizeUsageName("action", "cmd:stress-test")).toBe("cmd:stress-test");
    expect(normalizeUsageName("action", "cmd:open-th_abc123")).toBe("cmd:open-[id]");
    expect(normalizeUsageName("action", "cmd:term-自由现金流")).toBe("cmd:term-[id]");
    expect(normalizeUsageName("action", "cmd:step-3")).toBe("cmd:step-3");
    expect(normalizeUsageName("action", "cmd:<script>")).toBeNull();
  });

  it("merges duplicates and drops invalid names", () => {
    expect(
      mergeUsageEvents([
        { kind: "view", name: "/thesis/th_abc123?step=2", count: 1 },
        { kind: "view", name: "/thesis/th_zzz999?step=2", count: 2 },
        { kind: "action", name: "bad name", count: 5 },
      ]),
    ).toEqual([{ kind: "view", name: "/thesis/[id]?step=2", count: 3 }]);
  });
});

describe("usage_counters", () => {
  let db: KanonDb;
  let close: () => Promise<void>;
  let userA: string;
  let userB: string;

  async function register(phone: string) {
    const res = await withSystemContext(db, "auth_bootstrap", (tx) =>
      registerUser(tx, {
        phone,
        password: "Password123!",
        confirmPassword: "Password123!",
        displayName: phone.slice(-4),
        seedStarterWorkspace: false,
      }),
    );
    return res.user.id;
  }

  beforeAll(async () => {
    const mem = await createMemoryKanonDb({ enforceRls: true });
    db = mem.db;
    close = mem.close;
    userA = await register("+8613800006001");
    userB = await register("+8613800006002");
  });

  afterAll(async () => {
    await close();
  });

  it("increments one row per user, day, kind and name", async () => {
    const record = (userId: string, at: Date, name: string, count = 1) =>
      withTenantContext(db, userId, (tx) =>
        recordUsageEvents(tx, userId, [{ kind: "view", name, count }], at),
      );
    await record(userA, DAY_ONE, "/lab", 2);
    await record(userA, DAY_ONE, "/lab", 3);
    await record(userA, DAY_TWO, "/lab");
    await record(userB, DAY_TWO, "/lab");
    await withTenantContext(db, userA, (tx) =>
      recordUsageEvents(
        tx,
        userA,
        [{ kind: "action", name: "cmd:stress-test", count: 1 }],
        DAY_TWO,
      ),
    );

    const ownRows = await withTenantContext(db, userA, (tx) =>
      tx.select().from(usageCountersTable),
    );
    expect(ownRows.every((row) => row.userId === userA)).toBe(true);
    expect(ownRows.find((row) => row.day === "2026-12-10")?.count).toBe(5);
  });

  it("refuses writes on behalf of another user", async () => {
    await expect(
      withTenantContext(db, userB, (tx) =>
        recordUsageEvents(tx, userA, [{ kind: "view", name: "/", count: 1 }], DAY_TWO),
      ),
    ).rejects.toThrow();
    await expect(
      withTenantContext(db, userA, async (tx) => {
        await tx.execute(sql`UPDATE usage_counters SET kind = 'click' WHERE user_id = ${userA}`);
      }),
    ).rejects.toThrow();
  });

  it("summarises the window across tenants only in system context", async () => {
    const rows = await withSystemContext(db, "usage_export", (tx) =>
      listUsageSummary(tx, DAY_TWO, 28),
    );
    expect(rows).toEqual([
      {
        kind: "action",
        name: "cmd:stress-test",
        total: 1,
        users: 1,
        days: 1,
        lastDay: "2026-12-11",
      },
      { kind: "view", name: "/lab", total: 7, users: 2, days: 2, lastDay: "2026-12-11" },
    ]);
    const outside = await withSystemContext(db, "usage_export", (tx) =>
      listUsageSummary(tx, DAY_TWO, 1),
    );
    expect(outside.find((row) => row.name === "/lab")?.total).toBe(2);

    const md = renderUsageMarkdown(rows, 28);
    expect(md).toContain("# 使用计数 · 近 28 天");
    expect(md).toContain("| `/lab` | 7 | 2 | 2 | 2026-12-11 |");
    expect(renderUsageMarkdown([], 28)).toContain("暂无记录。");

    const tenantView = await withTenantContext(db, userB, (tx) =>
      listUsageSummary(tx, DAY_TWO, 28),
    );
    expect(tenantView.map((row) => row.users)).toEqual([1]);
  });
});

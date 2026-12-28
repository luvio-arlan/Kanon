import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { PLANS } from "../../../billing/entitlements";
import { createMemoryKanonDb, type KanonDb } from "../../client";
import { subscriptionsTable } from "../../schema";
import { registerUser } from "../auth-store";
import { createOrganization } from "../enterprise/organizations-and-rls-store";
import { withSystemContext, withTenantContext } from "../security/tenant-context";
import { countPlanUsage, resolveAccountPlan, setSubscription } from "./subscriptions-store";

describe("subscriptions", () => {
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

  const grant = (input: Omit<Parameters<typeof setSubscription>[1], "grantedBy">) =>
    withSystemContext(db, "auth_bootstrap", (tx) =>
      setSubscription(tx, { ...input, grantedBy: "test" }),
    );
  const planOf = (userId: string) =>
    withTenantContext(db, userId, (tx) => resolveAccountPlan(tx, userId));

  beforeAll(async () => {
    const mem = await createMemoryKanonDb({ enforceRls: true });
    db = mem.db;
    close = mem.close;
    userA = await register("+8613800007101");
    userB = await register("+8613800007102");
  });

  afterAll(async () => {
    await close();
  });

  it("starts everyone on the free plan with nothing used", async () => {
    const plan = await planOf(userA);
    expect(plan).toMatchObject({ plan: "free", via: "default", endsAt: null });
    expect(plan.entitlements.mcpConnections).toBe(PLANS.free.mcpConnections);
    const usage = await withTenantContext(db, userA, (tx) => countPlanUsage(tx, userA));
    expect(usage).toEqual({ hostedAiToday: 0, mcpConnections: 0, accessTokens: 0 });
  });

  it("applies a grant to its owner only and keeps the history when it changes", async () => {
    await grant({ subject: { userId: userA }, plan: "pro", days: 30 });
    expect(await planOf(userA)).toMatchObject({ plan: "pro", via: "user" });
    expect((await planOf(userB)).plan).toBe("free");
    const visibleToB = await withTenantContext(db, userB, async (tx) =>
      tx.select().from(subscriptionsTable),
    );
    expect(visibleToB).toEqual([]);

    await grant({ subject: { userId: userA }, plan: "free", days: null });
    expect((await planOf(userA)).plan).toBe("free");
    const history = await withTenantContext(db, userA, async (tx) =>
      tx.select().from(subscriptionsTable),
    );
    expect(history).toHaveLength(1);
  });

  it("refuses a tenant that tries to raise its own plan", async () => {
    await expect(
      withTenantContext(db, userB, (tx) =>
        setSubscription(tx, {
          subject: { userId: userB },
          plan: "team",
          days: null,
          grantedBy: userB,
        }),
      ),
    ).rejects.toThrow();
    expect((await planOf(userB)).plan).toBe("free");
  });

  it("covers the members of a subscribed organization and nobody else", async () => {
    const org = await withTenantContext(db, userA, (tx) =>
      createOrganization(tx, { createdBy: userA, name: "南山研究" }),
    );
    await grant({ subject: { orgId: org.id }, plan: "team", days: null });
    expect(await planOf(userA)).toMatchObject({ plan: "team", via: "org", orgName: "南山研究" });
    expect((await planOf(userB)).plan).toBe("free");
  });
});

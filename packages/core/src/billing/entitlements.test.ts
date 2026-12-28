import { describe, expect, it } from "vitest";
import {
  PLAN_IDS,
  PLANS,
  resolveCurrentSubscription,
  resolveEntitlements,
  type SubscriptionWindow,
} from "./entitlements";

const day = (iso: string) => new Date(`${iso}T00:00:00Z`);
const NOW = day("2026-12-27");

const sub = (
  plan: SubscriptionWindow["plan"],
  startsAt: string,
  endsAt: string | null,
): SubscriptionWindow => ({ plan, startsAt: day(startsAt), endsAt: endsAt ? day(endsAt) : null });

describe("plan entitlements", () => {
  it("never gives a higher plan less than a lower one", () => {
    const limits = PLAN_IDS.map((id) => PLANS[id]);
    for (const key of ["hostedAiDailyCalls", "mcpConnections", "accessTokens"] as const) {
      const values = limits.map((plan) => plan[key]);
      expect(values).toEqual([...values].sort((a, b) => a - b));
    }
  });

  it("ignores subscriptions that have not started or already ended", () => {
    expect(
      resolveCurrentSubscription(
        [sub("team", "2027-01-01", null), sub("pro", "2026-01-01", "2026-12-27")],
        NOW,
      ),
    ).toBeNull();
  });

  it("uses the highest current plan, then the one that lasts longest", () => {
    const longer = sub("team", "2026-01-01", "2027-06-01");
    const current = resolveCurrentSubscription(
      [sub("pro", "2026-01-01", null), sub("team", "2026-01-01", "2027-01-01"), longer],
      NOW,
    );
    expect(current).toBe(longer);
    expect(
      resolveCurrentSubscription([longer, sub("team", "2026-01-01", null)], NOW)?.endsAt,
    ).toBeNull();
  });

  it("lets the operator set the free hosted quota without lowering paid plans", () => {
    expect(resolveEntitlements("free", 0).hostedAiDailyCalls).toBe(0);
    expect(resolveEntitlements("pro", 5).hostedAiDailyCalls).toBe(PLANS.pro.hostedAiDailyCalls);
    expect(resolveEntitlements("pro", 500).hostedAiDailyCalls).toBe(500);
    expect(resolveEntitlements("free").hostedAiDailyCalls).toBe(PLANS.free.hostedAiDailyCalls);
  });
});

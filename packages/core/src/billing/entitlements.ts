export const PLAN_IDS = ["free", "pro", "team"] as const;
export type PlanId = (typeof PLAN_IDS)[number];
export type PaidPlanId = Exclude<PlanId, "free">;

export interface PlanEntitlements {
  hostedAiDailyCalls: number;
  mcpConnections: number;
  accessTokens: number;
}

export interface PlanDefinition extends PlanEntitlements {
  name: string;
  audience: string;
}

export const PLANS: Readonly<Record<PlanId, PlanDefinition>> = {
  free: {
    name: "个人版",
    audience: "一个人做研究",
    hostedAiDailyCalls: 20,
    mcpConnections: 5,
    accessTokens: 12,
  },
  pro: {
    name: "专业版",
    audience: "覆盖更多公司的专职研究员",
    hostedAiDailyCalls: 100,
    mcpConnections: 20,
    accessTokens: 50,
  },
  team: {
    name: "团队版",
    audience: "共用投研空间的团队",
    hostedAiDailyCalls: 300,
    mcpConnections: 50,
    accessTokens: 100,
  },
};

export interface SubscriptionWindow {
  plan: PaidPlanId;
  startsAt: Date;
  endsAt: Date | null;
}

const endOf = (sub: SubscriptionWindow) => sub.endsAt?.getTime() ?? Number.MAX_SAFE_INTEGER;

const isCurrent = (sub: SubscriptionWindow, now: Date) =>
  sub.startsAt <= now && (sub.endsAt === null || sub.endsAt > now);

export function resolveCurrentSubscription<T extends SubscriptionWindow>(
  subscriptions: readonly T[],
  now: Date,
): T | null {
  return (
    subscriptions
      .filter((sub) => isCurrent(sub, now))
      .sort(
        (a, b) => PLAN_IDS.indexOf(b.plan) - PLAN_IDS.indexOf(a.plan) || endOf(b) - endOf(a),
      )[0] ?? null
  );
}

export function resolveEntitlements(
  plan: PlanId,
  freeHostedAiDailyCalls?: number | null,
): PlanEntitlements {
  const { hostedAiDailyCalls, mcpConnections, accessTokens } = PLANS[plan];
  const baseline = freeHostedAiDailyCalls ?? PLANS.free.hostedAiDailyCalls;
  return {
    hostedAiDailyCalls: plan === "free" ? baseline : Math.max(baseline, hostedAiDailyCalls),
    mcpConnections,
    accessTokens,
  };
}

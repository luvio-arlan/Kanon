import crypto from "node:crypto";
import { and, eq, gt, isNotNull, isNull, or, sql } from "drizzle-orm";
import {
  type PaidPlanId,
  type PlanEntitlements,
  type PlanId,
  resolveCurrentSubscription,
  resolveEntitlements,
} from "../../../billing/entitlements";
import type { KanonDb } from "../../client";
import {
  apiTokensTable,
  mcpConnectionsTable,
  membershipsTable,
  organizationsTable,
  subscriptionsTable,
} from "../../schema";
import { countHostedAiCallsToday } from "../security/ai-usage-ledger-store";

const DAY_MS = 86_400_000;

export interface AccountPlan {
  plan: PlanId;
  via: "default" | "user" | "org";
  orgName: string | null;
  endsAt: Date | null;
  entitlements: PlanEntitlements;
}

export async function resolveAccountPlan(
  db: KanonDb,
  userId: string,
  options: { freeHostedAiDailyCalls?: number | null; now?: Date } = {},
): Promise<AccountPlan> {
  const rows = await db
    .select({
      plan: subscriptionsTable.plan,
      startsAt: subscriptionsTable.startsAt,
      endsAt: subscriptionsTable.endsAt,
      orgName: organizationsTable.name,
      orgId: subscriptionsTable.orgId,
    })
    .from(subscriptionsTable)
    .leftJoin(organizationsTable, eq(organizationsTable.id, subscriptionsTable.orgId))
    .leftJoin(
      membershipsTable,
      and(
        eq(membershipsTable.orgId, subscriptionsTable.orgId),
        eq(membershipsTable.userId, userId),
        isNotNull(membershipsTable.acceptedAt),
      ),
    )
    .where(or(eq(subscriptionsTable.userId, userId), eq(membershipsTable.userId, userId)));
  const current = resolveCurrentSubscription(rows, options.now ?? new Date());
  const plan = current?.plan ?? "free";
  return {
    plan,
    via: current ? (current.orgId ? "org" : "user") : "default",
    orgName: current?.orgName ?? null,
    endsAt: current?.endsAt ?? null,
    entitlements: resolveEntitlements(plan, options.freeHostedAiDailyCalls),
  };
}

export async function countPlanUsage(db: KanonDb, userId: string) {
  const [hostedAiToday, mcpConnections, accessTokens] = await Promise.all([
    countHostedAiCallsToday(db, userId),
    db.$count(mcpConnectionsTable, eq(mcpConnectionsTable.userId, userId)),
    db.$count(apiTokensTable, eq(apiTokensTable.userId, userId)),
  ]);
  return { hostedAiToday, mcpConnections, accessTokens };
}

export type SubscriptionSubject = { userId: string } | { orgId: string };

export async function setSubscription(
  db: KanonDb,
  input: {
    subject: SubscriptionSubject;
    plan: PlanId;
    days: number | null;
    grantedBy: string;
    note?: string;
    now?: Date;
  },
): Promise<{ plan: PlanId; endsAt: Date | null }> {
  const now = input.now ?? new Date();
  const { subject, plan } = input;
  await db
    .update(subscriptionsTable)
    .set({
      endsAt: sql`GREATEST(${subscriptionsTable.startsAt}, ${now.toISOString()}::timestamptz)`,
    })
    .where(
      and(
        "userId" in subject
          ? eq(subscriptionsTable.userId, subject.userId)
          : eq(subscriptionsTable.orgId, subject.orgId),
        or(isNull(subscriptionsTable.endsAt), gt(subscriptionsTable.endsAt, now)),
      ),
    );
  if (plan === "free") return { plan, endsAt: null };
  const endsAt = input.days === null ? null : new Date(now.getTime() + input.days * DAY_MS);
  await insertSubscription(db, { ...subject, plan, startsAt: now, endsAt, ...grantOf(input) });
  return { plan, endsAt };
}

const grantOf = (input: { grantedBy: string; note?: string }) => ({
  grantedBy: input.grantedBy,
  note: input.note?.trim() || null,
});

async function insertSubscription(
  db: KanonDb,
  row: SubscriptionSubject & {
    plan: PaidPlanId;
    startsAt: Date;
    endsAt: Date | null;
    grantedBy: string;
    note: string | null;
  },
) {
  await db.insert(subscriptionsTable).values({ id: `sub_${crypto.randomUUID()}`, ...row });
}

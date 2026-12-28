import { sql } from "drizzle-orm";
import { check, index, pgTable, text, timestamp } from "drizzle-orm/pg-core";
import type { PaidPlanId } from "../../billing/entitlements";
import { kanonSubscriptionsPolicies } from "../repositories/security/rls-policies";
import { organizationsTable } from "../schema-enterprise";
import { usersTable } from "../schema-extensions";

export const subscriptionsTable = pgTable(
  "subscriptions",
  {
    id: text("id").primaryKey(),
    userId: text("user_id").references(() => usersTable.id, { onDelete: "cascade" }),
    orgId: text("org_id").references(() => organizationsTable.id, { onDelete: "cascade" }),
    plan: text("plan").$type<PaidPlanId>().notNull(),
    startsAt: timestamp("starts_at", { withTimezone: true }).notNull().defaultNow(),
    endsAt: timestamp("ends_at", { withTimezone: true }),
    grantedBy: text("granted_by").notNull(),
    note: text("note"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("idx_subscriptions_user").on(t.userId).where(sql`${t.userId} IS NOT NULL`),
    index("idx_subscriptions_org").on(t.orgId).where(sql`${t.orgId} IS NOT NULL`),
    check("subscriptions_subject_check", sql`(${t.userId} IS NULL) <> (${t.orgId} IS NULL)`),
    check("subscriptions_plan_check", sql`${t.plan} IN ('pro', 'team')`),
    check("subscriptions_window_check", sql`${t.endsAt} IS NULL OR ${t.endsAt} >= ${t.startsAt}`),
    ...kanonSubscriptionsPolicies(),
  ],
).enableRLS();

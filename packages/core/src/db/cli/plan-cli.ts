import os from "node:os";
import { parseArgs } from "node:util";
import { eq, or } from "drizzle-orm";
import { PLAN_IDS, PLANS, type PlanId } from "../../billing/entitlements";
import type { KanonDb } from "../client";
import {
  type SubscriptionSubject,
  setSubscription,
} from "../repositories/billing/subscriptions-store";
import { findUserByPhoneE164 } from "../repositories/enterprise/organizations-and-rls-store";
import { withSystemContext } from "../repositories/security/tenant-context";
import { organizationsTable } from "../schema";
import { failCli, openCliDb } from "./open-cli-db";

const TAG = "plan:grant";

function parseCliArgs() {
  const { values } = parseArgs({
    options: {
      phone: { type: "string" },
      org: { type: "string" },
      plan: { type: "string" },
      days: { type: "string" },
      note: { type: "string" },
    },
    strict: true,
  });
  const plan = PLAN_IDS.find((id) => id === values.plan);
  if (!plan) failCli(TAG, `--plan must be one of ${PLAN_IDS.join(", ")}.`);
  if (Boolean(values.phone) === Boolean(values.org)) {
    failCli(TAG, "Pass exactly one of --phone <E.164> or --org <slug or id>.");
  }
  const days = values.days === undefined ? null : Number(values.days);
  if (days !== null && !(Number.isInteger(days) && days > 0)) {
    failCli(TAG, "--days must be a positive whole number; leave it out for no end date.");
  }
  return { ...values, plan: plan as PlanId, days };
}

async function findSubject(
  db: KanonDb,
  args: { phone?: string; org?: string },
): Promise<SubscriptionSubject> {
  if (args.phone) {
    const user = await findUserByPhoneE164(db, args.phone);
    if (!user) throw new Error("No user has this phone number.");
    return { userId: user.id };
  }
  const [org] = await db
    .select({ id: organizationsTable.id })
    .from(organizationsTable)
    .where(
      or(eq(organizationsTable.slug, args.org ?? ""), eq(organizationsTable.id, args.org ?? "")),
    );
  if (!org) throw new Error("No organization has this slug or id.");
  return { orgId: org.id };
}

async function main() {
  const args = parseCliArgs();
  const { db, close } = await openCliDb(TAG);
  try {
    const granted = await withSystemContext(db, "auth_bootstrap", async (tx) =>
      setSubscription(tx, {
        subject: await findSubject(tx, args),
        plan: args.plan,
        days: args.days,
        note: args.note,
        grantedBy: `cli:${os.userInfo().username}`,
      }),
    );
    const until = granted.endsAt ? `到 ${granted.endsAt.toISOString().slice(0, 10)}` : "长期有效";
    process.stdout.write(`${PLANS[granted.plan].name}，${until}\n`);
  } catch (err) {
    failCli(TAG, err instanceof Error ? err.message : String(err));
  } finally {
    await close();
  }
}

void main();

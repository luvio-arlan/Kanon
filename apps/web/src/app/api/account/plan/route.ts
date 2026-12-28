import { AccountPlanResponseSchema } from "@kanon/core";
import { countPlanUsage } from "@kanon/core/db";
import { loadAccountPlan } from "../../_lib/account/account-plan";
import { requireWorkspaceContext } from "../../_lib/auth-session";
import { isHostedAiConfigured } from "../../_lib/byok-headers";
import { jsonOk } from "../../_lib/http";

export const dynamic = "force-dynamic";

export async function GET() {
  const startedAt = performance.now();
  const auth = await requireWorkspaceContext(startedAt);
  if (!auth.ok) return auth.response;
  const { plan, used } = await auth.withDb(async (tx) => ({
    plan: await loadAccountPlan(tx, auth.user.id),
    used: await countPlanUsage(tx, auth.user.id),
  }));
  const limits = plan.entitlements;
  return jsonOk(
    AccountPlanResponseSchema.parse({
      plan: plan.plan,
      via: plan.via,
      orgName: plan.orgName,
      endsAt: plan.endsAt?.toISOString() ?? null,
      hostedAiAvailable: isHostedAiConfigured(),
      usage: {
        hostedAiToday: { used: used.hostedAiToday, limit: limits.hostedAiDailyCalls },
        mcpConnections: { used: used.mcpConnections, limit: limits.mcpConnections },
        accessTokens: { used: used.accessTokens, limit: limits.accessTokens },
      },
    }),
    startedAt,
  );
}

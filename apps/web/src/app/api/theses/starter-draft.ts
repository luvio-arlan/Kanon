import { draftStarterHypotheses } from "@kanon/ai";
import type { CreateThesisInputSchema } from "@kanon/core";
import { recordAiUsage } from "@kanon/core/db";
import type { requireWorkspaceContext } from "../_lib/auth-session";
import {
  buildAiUsageEntry,
  checkHostedAiQuota,
  isHostedAiConfigured,
  resolveEffectiveByok,
} from "../_lib/byok-headers";

type Auth = Extract<Awaited<ReturnType<typeof requireWorkspaceContext>>, { ok: true }>;
type CreateData = ReturnType<typeof CreateThesisInputSchema.parse>;

export async function withDraftedStarters(
  auth: Auth,
  request: Request,
  data: CreateData,
  startedAt: number,
): Promise<{ data: CreateData; recordUsage: (thesisId: string) => Promise<void> }> {
  const noop = { data, recordUsage: async () => undefined };
  if (data.starterHypotheses) return noop;
  const byok = await auth.withDb((tx) => resolveEffectiveByok(tx, auth.user.id, request));
  if (!byok && !isHostedAiConfigured()) return noop;
  if (!byok && (await checkHostedAiQuota(auth.withDb, auth.user.id, request, startedAt))) {
    return noop;
  }
  const draft = await draftStarterHypotheses({
    ticker: data.ticker,
    companyName: data.companyName,
    sectorTag: data.sectorTag,
    byok,
  });
  if (!draft) return noop;
  return {
    data: { ...data, starterHypotheses: draft.hypotheses },
    recordUsage: async (thesisId) => {
      const entry = await buildAiUsageEntry({
        userId: auth.user.id,
        thesisId,
        route: "/api/theses",
        engine: "vercel-ai-sdk",
        byok,
        usage: draft.usage,
      });
      await auth.withDb((tx) => recordAiUsage(tx, entry)).catch(() => undefined);
    },
  };
}

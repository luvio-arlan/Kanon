import { AgentApplyRequestSchema, AgentApplyResponseSchema } from "@kanon/core";
import {
  applyAgentProposalsAtomic,
  getAgentRunThesisId,
  StaleHypothesisProposalError,
} from "@kanon/core/db";
import { requireWorkspaceContext } from "../../../_lib/auth-session";
import { jsonError, jsonOk, readValidatedBody } from "../../../_lib/http";
import {
  checkPersistentRateLimit,
  checkPrincipalRateLimit,
  verifySameOrigin,
} from "../../../_lib/request-guards";
import { requireThesisAccess } from "../../../_lib/thesis-guard";

export const dynamic = "force-dynamic";

const APPLY_RATE_POLICY = { bucket: "ai_agent_apply", maxRequests: 40, windowMs: 60 * 1000 };

function resolveProposalIds(data: { proposalIds?: string[]; proposalId?: string }) {
  if (data.proposalIds?.length) return data.proposalIds;
  return data.proposalId ? [data.proposalId] : [];
}

function missingRun(startedAt: number) {
  return {
    ok: false as const,
    response: jsonError("未找到对应的 Agent 审计记录。", 404, startedAt, "NOT_FOUND"),
  };
}

export async function POST(request: Request) {
  const startedAt = performance.now();
  const originErr = verifySameOrigin(request, startedAt);
  if (originErr) return originErr;
  const rateErr = await checkPersistentRateLimit(request, APPLY_RATE_POLICY, startedAt);
  if (rateErr) return rateErr;
  const auth = await requireWorkspaceContext(startedAt);
  if (!auth.ok) return auth.response;
  const principalErr = await checkPrincipalRateLimit(auth.user.id, APPLY_RATE_POLICY, startedAt);
  if (principalErr) return principalErr;
  const parsed = await readValidatedBody(
    request,
    startedAt,
    AgentApplyRequestSchema,
    "提案参数不合法。",
  );
  if (!parsed.ok) return parsed.response;
  const proposalIds = resolveProposalIds(parsed.data);
  const outcome = await auth
    .withDb(async (tx) => {
      const thesisId = await getAgentRunThesisId(tx, parsed.data.runId);
      if (!thesisId) return missingRun(startedAt);
      const guard = await requireThesisAccess(tx, thesisId, auth.user.id, "write", startedAt);
      if (!guard.ok) return { ok: false as const, response: guard.response };
      const applied = await applyAgentProposalsAtomic(tx, {
        runId: parsed.data.runId,
        proposalIds,
        userId: auth.user.id,
      });
      if (!applied) return missingRun(startedAt);
      return { ok: true as const, applied };
    })
    .catch((err: unknown) => {
      if (!(err instanceof StaleHypothesisProposalError)) throw err;
      return {
        ok: false as const,
        response: jsonError(
          "假设已变化或旧提案无法定位，未写入本批修订。请重新运行投委会。",
          409,
          startedAt,
          "CONFLICT",
        ),
      };
    });
  if (!outcome.ok) return outcome.response;
  const { applied } = outcome;
  return jsonOk(AgentApplyResponseSchema.parse({ ok: true, ...applied }), startedAt);
}

import { AgentRequestSchema } from "@kanon/ai";
import { AgentRunsListResponseSchema, DeleteOkResponseSchema } from "@kanon/core";
import { deleteAgentRun, getAgentRunThesisId, getThesisById, listAgentRuns } from "@kanon/core/db";
import { requireWorkspaceContext } from "../../_lib/auth-session";
import {
  checkHostedAiQuota,
  meterAiUsage,
  releaseHostedAiQuota,
  resolveEffectiveByok,
  validateByokBaseUrl,
} from "../../_lib/byok-headers";
import { jsonError, jsonOk, readValidatedBody } from "../../_lib/http";
import {
  checkPersistentRateLimit,
  checkPrincipalRateLimit,
  verifySameOrigin,
} from "../../_lib/request-guards";
import type { AgentStreamParams } from "../../_lib/research/agent-evidence";
import { requireThesisAccess } from "../../_lib/thesis-guard";
import { type AgentMeter, createAgentSseStream, SSE_HEADERS } from "./agent-stream";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const AGENT_RATE_POLICY = { bucket: "ai_agent", maxRequests: 15, windowMs: 60 * 1000 };

async function persistUsage(params: AgentStreamParams, meter: AgentMeter) {
  const tokens = (meter.usage?.promptTokens ?? 0) + (meter.usage?.completionTokens ?? 0);
  if (!meter.engine && tokens === 0) {
    await releaseHostedAiQuota(params.withDb, params.userId, params.byok);
    return;
  }
  await meterAiUsage(params.withDb, {
    userId: params.userId,
    thesisId: params.thesis.id,
    route: "/api/ai/agent",
    engine: meter.engine ?? "vercel-ai-sdk",
    byok: params.byok,
    usage: meter.usage,
  });
}

export async function GET(request: Request) {
  const startedAt = performance.now();
  const auth = await requireWorkspaceContext(startedAt);
  if (!auth.ok) return auth.response;

  const thesisId = new URL(request.url).searchParams.get("thesisId")?.trim();
  if (!thesisId) return jsonError("请提供研究标的 ID。", 400, startedAt, "INVALID");
  const outcome = await auth.withDb(async (tx) => {
    const guard = await requireThesisAccess(tx, thesisId, auth.user.id, "read", startedAt);
    if (!guard.ok) return guard;
    return { ok: true as const, runs: await listAgentRuns(tx, thesisId, 5) };
  });
  if (!outcome.ok) return outcome.response;
  return jsonOk(AgentRunsListResponseSchema.parse({ runs: outcome.runs }), startedAt);
}

async function resolveAgentThesisAndByok(
  tx: import("@kanon/core/db").KanonDb,
  thesisId: string,
  userId: string,
  request: Request,
  startedAt: number,
) {
  const thesis = await getThesisById(tx, thesisId, userId);
  if (!thesis) {
    return {
      ok: false as const,
      response: jsonError("未找到对应标的档案。", 404, startedAt, "NOT_FOUND"),
    };
  }
  const byok = await resolveEffectiveByok(tx, userId, request);
  const baseUrlErr = validateByokBaseUrl(byok, startedAt);
  if (baseUrlErr) return { ok: false as const, response: baseUrlErr };
  const quotaErr = await checkHostedAiQuota(tx, userId, byok, startedAt);
  if (quotaErr) return { ok: false as const, response: quotaErr };
  return { ok: true as const, thesis, byok };
}

export async function POST(request: Request) {
  const startedAt = performance.now();
  const originErr = verifySameOrigin(request, startedAt);
  if (originErr) return originErr;
  const rateErr = await checkPersistentRateLimit(request, AGENT_RATE_POLICY, startedAt);
  if (rateErr) return rateErr;
  const auth = await requireWorkspaceContext(startedAt);
  if (!auth.ok) return auth.response;
  const principalErr = await checkPrincipalRateLimit(auth.user.id, AGENT_RATE_POLICY, startedAt);
  if (principalErr) return principalErr;
  const parsed = await readValidatedBody(
    request,
    startedAt,
    AgentRequestSchema,
    "Agent 参数不合法。",
  );
  if (!parsed.ok) return parsed.response;
  const init = await auth.withDb(async (tx) => {
    const guard = await requireThesisAccess(
      tx,
      parsed.data.thesisId,
      auth.user.id,
      "write",
      startedAt,
    );
    if (!guard.ok) return { ok: false as const, response: guard.response };
    return resolveAgentThesisAndByok(tx, parsed.data.thesisId, auth.user.id, request, startedAt);
  });
  if (!init.ok) return init.response;
  const streamParams: AgentStreamParams = {
    withDb: auth.withDb,
    thesis: init.thesis,
    userId: auth.user.id,
    request,
    sourceText: parsed.data.sourceText,
    byok: init.byok,
  };
  const stream = createAgentSseStream(streamParams, (meter) => persistUsage(streamParams, meter));
  return new Response(stream, { headers: SSE_HEADERS });
}

export async function DELETE(request: Request) {
  const startedAt = performance.now();
  const originErr = verifySameOrigin(request, startedAt);
  if (originErr) return originErr;
  const rateErr = await checkPersistentRateLimit(request, AGENT_RATE_POLICY, startedAt);
  if (rateErr) return rateErr;
  const auth = await requireWorkspaceContext(startedAt);
  if (!auth.ok) return auth.response;
  const principalErr = await checkPrincipalRateLimit(auth.user.id, AGENT_RATE_POLICY, startedAt);
  if (principalErr) return principalErr;
  const runId = new URL(request.url).searchParams.get("runId")?.trim();
  if (!runId) return jsonError("请提供审计记录 ID。", 400, startedAt, "INVALID");

  return auth.withDb(async (tx) => {
    const thesisId = await getAgentRunThesisId(tx, runId);
    if (!thesisId) return jsonError("未找到对应审计记录。", 404, startedAt, "NOT_FOUND");
    const guard = await requireThesisAccess(tx, thesisId, auth.user.id, "write", startedAt);
    if (!guard.ok) return guard.response;
    const ok = await deleteAgentRun(tx, runId, thesisId);
    if (!ok) return jsonError("未找到对应审计记录。", 404, startedAt, "NOT_FOUND");
    return jsonOk(DeleteOkResponseSchema.parse({ ok: true }), startedAt);
  });
}

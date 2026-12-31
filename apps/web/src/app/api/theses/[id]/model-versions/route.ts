import {
  computeLiveModel,
  type LiveModelDriverInputs,
  LiveModelDriverInputsSchema,
  type LiveModelReadyResult,
  referencePriceDate,
  resolveThesisCurrency,
} from "@kanon/core";
import {
  getSecSnapshotForUser,
  getThesisById,
  type KanonDb,
  listModelVersions,
  saveModelVersion,
} from "@kanon/core/db";
import type { NextResponse } from "next/server";
import { z } from "zod";
import { requireWorkspaceContext } from "../../../_lib/auth-session";
import { formatZodError, jsonError, jsonOk, readJsonBody } from "../../../_lib/http";
import { checkWriteRateLimit, verifySameOrigin } from "../../../_lib/request-guards";
import { requireThesisAccess } from "../../../_lib/thesis-guard";

export const dynamic = "force-dynamic";

const SaveVersionEnvelopeSchema = z.object({
  label: z.string().trim().max(80).default(""),
  modelKind: z.string().trim().min(1).max(40).default("fcff_dcf"),
  notes: z.string().trim().max(500).default(""),
  liveInputs: z.unknown().optional(),
  inputs: z.record(z.string(), z.unknown()).optional(),
  outputs: z.record(z.string(), z.unknown()).optional(),
});

type SaveVersionEnvelope = z.infer<typeof SaveVersionEnvelopeSchema>;

const MODEL_ERROR_META = {
  template_inapplicable: { status: 422, code: "TEMPLATE_INAPPLICABLE" },
  missing_balance_sheet: { status: 422, code: "MISSING_BALANCE_SHEET" },
  missing_base: { status: 422, code: "MISSING_SEC_BASE" },
  invalid_inputs: { status: 400, code: "INVALID_MODEL_INPUTS" },
} as const;

function buildServerOutputs(model: LiveModelReadyResult): Record<string, unknown> {
  const pickScenario = (s: LiveModelReadyResult["scenarios"]["base"]) => ({
    probability: s.probability,
    fairValuePerShare: s.fairValuePerShare,
    upsidePct: s.upsidePct,
    cagrPct: s.cagrPct,
  });
  return {
    serverRecomputed: true,
    formulaVersion: model.formulaVersion,
    priceAsOf: model.priceAsOf,
    currency: model.currency,
    fairValuePerShare: model.baseDcf.fairValuePerShare,
    weightedTargetPrice: model.weightedTargetPrice,
    weightedUpsidePct: model.weightedUpsidePct,
    riskRewardRatio: model.riskRewardRatio,
    isAsymmetricFloor: model.isAsymmetricFloor,
    enterpriseValueB: model.baseDcf.enterpriseValueB,
    equityValueB: model.baseDcf.equityValueB,
    dilutedSharesM: model.baseDcf.dilutedSharesM,
    netDebtB: model.scenarios.base.netDebtB,
    terminalValueSharePct: model.baseDcf.terminalValueSharePct,
    valueDestroyingGrowth: model.baseDcf.valueDestroyingGrowth,
    scenarios: {
      bear: pickScenario(model.scenarios.bear),
      base: pickScenario(model.scenarios.base),
      bull: pickScenario(model.scenarios.bull),
    },
  };
}

function buildServerInputs(model: LiveModelReadyResult): Record<string, unknown> {
  return {
    formulaVersion: model.formulaVersion,
    priceAsOf: model.priceAsOf,
    currency: model.currency,
    currentPrice: model.currentPrice,
    horizonYears: model.horizonYears,
    base: model.base,
    liveInputs: model.drivers,
  };
}

function extractLiveCandidate(body: SaveVersionEnvelope) {
  if (body.liveInputs !== undefined) return { isLive: true, raw: body.liveInputs };
  if (body.inputs && "liveInputs" in body.inputs) {
    return { isLive: true, raw: body.inputs.liveInputs };
  }
  if (body.modelKind === "live_model") return { isLive: true, raw: body.inputs };
  return { isLive: false, raw: undefined };
}

type ParsedSavePayload =
  | { ok: false; response: NextResponse }
  | { ok: true; mode: "live"; body: SaveVersionEnvelope; drivers: LiveModelDriverInputs }
  | {
      ok: true;
      mode: "legacy";
      body: SaveVersionEnvelope;
      inputs: Record<string, unknown>;
      outputs: Record<string, unknown>;
    };

async function parseSaveRequest(request: Request, startedAt: number): Promise<ParsedSavePayload> {
  const rawBody = await readJsonBody(request, startedAt);
  if (!rawBody.ok) return rawBody;
  const parsed = SaveVersionEnvelopeSchema.safeParse(rawBody.data);
  if (!parsed.success) {
    const msg = formatZodError(parsed.error, "请提供有效的模型输入与输出快照。");
    return { ok: false, response: jsonError(msg, 400, startedAt, "INVALID_MODEL_VERSION") };
  }
  const body = parsed.data;
  const live = extractLiveCandidate(body);
  if (live.isLive) {
    const validated = LiveModelDriverInputsSchema.safeParse(live.raw);
    if (!validated.success) {
      const msg = formatZodError(validated.error, "活模型驱动假设校验失败。");
      return { ok: false, response: jsonError(msg, 400, startedAt, "INVALID_MODEL_INPUTS") };
    }
    return { ok: true, mode: "live", body, drivers: validated.data };
  }
  if (!body.inputs || !body.outputs) {
    return {
      ok: false,
      response: jsonError(
        "请提供有效的模型输入与输出快照。",
        400,
        startedAt,
        "INVALID_MODEL_VERSION",
      ),
    };
  }
  if (body.outputs.serverRecomputed === true || "formulaVersion" in body.outputs) {
    return {
      ok: false,
      response: jsonError("非活模型快照不可伪造重算标记。", 400, startedAt, "SPOOFED_SERVER_FLAG"),
    };
  }
  return {
    ok: true,
    mode: "legacy",
    body,
    inputs: body.inputs,
    outputs: { ...body.outputs, serverRecomputed: false },
  };
}

async function saveRecomputedLiveVersion(params: {
  tx: KanonDb;
  thesisId: string;
  userId: string;
  body: SaveVersionEnvelope;
  drivers: LiveModelDriverInputs;
  startedAt: number;
}) {
  const { tx, thesisId, userId, body, drivers, startedAt } = params;
  const thesis = await getThesisById(tx, thesisId, userId);
  if (!thesis) return jsonError("未找到该研究标的。", 404, startedAt, "NOT_FOUND");
  const secSnapshot = await getSecSnapshotForUser(tx, thesis.ticker, userId);
  const priceAsOf =
    drivers.priceAsOf === "unavailable" ? referencePriceDate(thesis) : drivers.priceAsOf;
  const model = computeLiveModel({
    ticker: thesis.ticker,
    companyName: thesis.companyName,
    sectorTag: thesis.sectorTag,
    currency: resolveThesisCurrency({
      ticker: thesis.ticker,
      secReportingCurrency: secSnapshot?.reportingCurrency,
    }),
    currentPrice: thesis.currentPrice,
    horizonYears: thesis.horizonYears,
    annuals: secSnapshot?.annuals ?? [],
    drivers: { ...drivers, priceAsOf },
  });
  if (model.status !== "ready") {
    const meta = MODEL_ERROR_META[model.status];
    return jsonError(model.reason, meta.status, startedAt, meta.code);
  }
  const version = await saveModelVersion(tx, {
    thesisId,
    userId,
    label: body.label || `${thesis.ticker} 活模型 (${model.drivers.waccPct}% WACC)`,
    modelKind: body.modelKind,
    inputs: {
      ...buildServerInputs(model),
      reportingCurrency: secSnapshot?.reportingCurrency ?? "USD",
    },
    outputs: buildServerOutputs(model),
    notes: body.notes,
  });
  return jsonOk({ version }, startedAt, 201);
}

export async function GET(_request: Request, ctx: { params: Promise<{ id: string }> }) {
  const startedAt = performance.now();
  const auth = await requireWorkspaceContext(startedAt);
  if (!auth.ok) return auth.response;
  const { id } = await ctx.params;
  return auth.withDb(async (tx) => {
    const guard = await requireThesisAccess(tx, id, auth.user.id, "read", startedAt);
    if (!guard.ok) return guard.response;
    const versions = await listModelVersions(tx, id);
    return jsonOk({ versions }, startedAt);
  });
}

export async function POST(request: Request, ctx: { params: Promise<{ id: string }> }) {
  const startedAt = performance.now();
  const csrfErr = verifySameOrigin(request, startedAt);
  if (csrfErr) return csrfErr;
  const auth = await requireWorkspaceContext(startedAt);
  if (!auth.ok) return auth.response;
  const rateErr = await checkWriteRateLimit(auth.user.id, startedAt);
  if (rateErr) return rateErr;
  const payload = await parseSaveRequest(request, startedAt);
  if (!payload.ok) return payload.response;
  const { id } = await ctx.params;
  return auth.withDb(async (tx) => {
    const guard = await requireThesisAccess(tx, id, auth.user.id, "write", startedAt);
    if (!guard.ok) return guard.response;
    if (payload.mode === "live") {
      return saveRecomputedLiveVersion({
        tx,
        thesisId: id,
        userId: auth.user.id,
        body: payload.body,
        drivers: payload.drivers,
        startedAt,
      });
    }
    const version = await saveModelVersion(tx, {
      thesisId: id,
      userId: auth.user.id,
      label: payload.body.label,
      modelKind: payload.body.modelKind,
      inputs: payload.inputs,
      outputs: payload.outputs,
      notes: payload.body.notes,
    });
    return jsonOk({ version }, startedAt, 201);
  });
}

import { type ByokCredentials, ByokProviderSchema, sanitizeProviderBaseUrl } from "@kanon/ai";
import {
  type KanonDb,
  recordAiUsage,
  releaseHostedAiReservation,
  reserveHostedAiCall,
  resolveUserAiCredential,
} from "@kanon/core/db";
import { jsonError } from "./http";
import { generateRequestId, logStructuredApiEvent } from "./logger";

const PROVIDER_FALLBACK_ORDER = ["gemini", "anthropic", "openai", "openai_compatible"] as const;

export function parseByokHeaders(request: Request): ByokCredentials | undefined {
  const rawProvider = request.headers.get("x-kanon-ai-provider");
  const apiKey = request.headers.get("x-kanon-ai-key")?.trim();
  if (!rawProvider || !apiKey) return undefined;
  const parsed = ByokProviderSchema.safeParse(rawProvider);
  if (!parsed.success) return undefined;
  const model = request.headers.get("x-kanon-ai-model")?.trim() || undefined;
  const baseUrl = request.headers.get("x-kanon-ai-base-url")?.trim() || undefined;
  return { provider: parsed.data, apiKey, model, baseUrl };
}

export async function resolveEffectiveByok(
  db: KanonDb,
  userId: string,
  request: Request,
): Promise<ByokCredentials | undefined> {
  const fromHeaders = parseByokHeaders(request);
  if (fromHeaders) return fromHeaders;
  const preferred = ByokProviderSchema.safeParse(request.headers.get("x-kanon-ai-provider"));
  return resolveUserAiCredential(
    db,
    userId,
    preferred.success
      ? [...new Set([preferred.data, ...PROVIDER_FALLBACK_ORDER])]
      : PROVIDER_FALLBACK_ORDER,
  );
}

export function validateByokBaseUrl(
  byok: ByokCredentials | undefined,
  startedAt: number,
): Response | null {
  const raw = byok?.baseUrl?.trim();
  if (!raw) return null;
  if (sanitizeProviderBaseUrl(raw)) return null;
  return jsonError(
    "自定义模型接口地址不合法或存在安全风险（需合法公网 HTTPS）。",
    400,
    startedAt,
    "INVALID_BASE_URL",
  );
}

export interface AiUsageEntry {
  userId: string;
  thesisId: string;
  route: string;
  provider: string;
  model: string;
  promptTokens: number;
  completionTokens: number;
  costUsd: number;
  keySource: "byok" | "hosted";
}

export async function buildAiUsageEntry(params: {
  userId: string;
  thesisId: string;
  route: string;
  engine: string;
  byok?: ByokCredentials;
  usage?: { promptTokens: number; completionTokens: number };
}): Promise<AiUsageEntry> {
  const { estimateTokenCostUsd, resolveDefaultModelId, resolveHostedCredentials } = await import(
    "@kanon/ai"
  );
  const promptTokens = Math.max(0, Math.round(params.usage?.promptTokens ?? 0));
  const completionTokens = Math.max(0, Math.round(params.usage?.completionTokens ?? 0));
  const local = params.engine === "grounded-local" && promptTokens + completionTokens === 0;
  const credentials = local ? undefined : (params.byok ?? resolveHostedCredentials());
  const provider = credentials?.provider ?? params.engine;
  const model = credentials
    ? credentials.model?.trim() || resolveDefaultModelId(credentials.provider)
    : provider;
  const costUsd =
    promptTokens + completionTokens > 0
      ? estimateTokenCostUsd({ modelId: model, promptTokens, completionTokens })
      : 0;
  return {
    userId: params.userId,
    thesisId: params.thesisId,
    route: params.route,
    provider,
    model,
    promptTokens,
    completionTokens,
    costUsd,
    keySource: params.byok ? "byok" : "hosted",
  };
}

const DEFAULT_HOSTED_DAILY_CALLS = 20;

function hostedDailyLimit(): number {
  const raw = Number(process.env.KANON_HOSTED_AI_DAILY_CALLS);
  return Number.isInteger(raw) && raw >= 0 ? raw : DEFAULT_HOSTED_DAILY_CALLS;
}

export function isHostedAiConfigured(): boolean {
  return ["GEMINI_API_KEY", "ANTHROPIC_API_KEY", "OPENAI_API_KEY"].some((k) =>
    Boolean(process.env[k]?.trim()),
  );
}

export async function checkHostedAiQuota(
  tx: KanonDb,
  userId: string,
  byok: ByokCredentials | undefined,
  startedAt: number,
): Promise<Response | null> {
  if (byok || !isHostedAiConfigured()) return null;
  const reserved = await reserveHostedAiCall(tx, {
    userId,
    route: "reserved",
    dailyLimit: hostedDailyLimit(),
  });
  return reserved
    ? null
    : jsonError("今日托管 AI 额度已用完，可在设置中接入自有密钥。", 429, startedAt, "HOSTED_QUOTA");
}

export async function releaseHostedAiQuota(
  withDb: <T>(fn: (tx: KanonDb) => Promise<T>) => Promise<T>,
  userId: string,
  byok: ByokCredentials | undefined,
): Promise<void> {
  if (byok || !isHostedAiConfigured()) return;
  await withDb((tx) => releaseHostedAiReservation(tx, userId)).catch(() => undefined);
}

export async function meterAiUsage(
  withDb: <T>(fn: (tx: KanonDb) => Promise<T>) => Promise<T>,
  params: Parameters<typeof buildAiUsageEntry>[0],
): Promise<void> {
  const tokens = (params.usage?.promptTokens ?? 0) + (params.usage?.completionTokens ?? 0);
  if (params.engine === "grounded-local" && tokens === 0) {
    await releaseHostedAiQuota(withDb, params.userId, params.byok);
    return;
  }
  try {
    const entry = await buildAiUsageEntry(params);
    await withDb((tx) => recordAiUsage(tx, entry));
  } catch (err) {
    logStructuredApiEvent({
      level: "error",
      requestId: generateRequestId(),
      status: 500,
      durationMs: 0,
      code: "AI_USAGE_METER_FAILED",
      route: params.route,
      userId: params.userId,
      message: err instanceof Error ? err.message : String(err),
    });
  }
}

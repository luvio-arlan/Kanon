import { createAnthropic } from "@ai-sdk/anthropic";
import { createGoogleGenerativeAI } from "@ai-sdk/google";
import { createOpenAI } from "@ai-sdk/openai";
import { type ByokProvider, OPENAI_COMPATIBLE_DEFAULT_BASE_URL } from "@kanon/core";
import { type LanguageModel, type LanguageModelMiddleware, wrapLanguageModel } from "ai";
import { createSafeByokFetch, sanitizeProviderBaseUrl } from "../copilot/safe-provider-fetch";
import { createCompatibleFetch } from "./compatible-fetch";
import { compatibleEndpointMiddleware } from "./json-object-middleware";
import { resolveDefaultModelId } from "./registry";

export interface ByokCredentials {
  provider: ByokProvider;
  apiKey: string;
  model?: string;
  baseUrl?: string;
}

type WrappableModel = Parameters<typeof wrapLanguageModel>[0]["model"];

const REASONS_BY_DEFAULT: Readonly<Record<ByokProvider, RegExp | null>> = {
  gemini: /^gemini-[3-9]/,
  anthropic: /^claude-(?:opus|sonnet|haiku|fable)-5/,
  openai: /^gpt-[5-9](?!.*(?:chat|pro))/,
  openai_compatible: null,
};

const lowReasoningMiddleware: LanguageModelMiddleware = {
  specificationVersion: "v4",
  transformParams: async ({ params }) => ({ ...params, reasoning: params.reasoning ?? "low" }),
};

function withDefaults(provider: ByokProvider, modelId: string, model: WrappableModel) {
  return REASONS_BY_DEFAULT[provider]?.test(modelId)
    ? wrapLanguageModel({ model, middleware: lowReasoningMiddleware })
    : model;
}

function createCompatibleModel(apiKey: string, modelId: string, baseURL: string): LanguageModel {
  const { hostname } = new URL(baseURL);
  const fetch = createCompatibleFetch(createSafeByokFetch(), hostname);
  const chat = createOpenAI({ apiKey, baseURL, fetch }).chat(modelId);
  return wrapLanguageModel({ model: chat, middleware: compatibleEndpointMiddleware(hostname) });
}

function isOfficialOpenAi(baseURL: string | undefined): boolean {
  return !baseURL || new URL(baseURL).hostname === "api.openai.com";
}

function resolveBaseUrl(raw: string | undefined): string | undefined {
  const baseURL = sanitizeProviderBaseUrl(raw);
  if (raw?.trim() && !baseURL) throw new Error("Invalid or disallowed custom provider baseUrl");
  return baseURL;
}

function createFirstPartyModel(
  provider: ByokCredentials["provider"],
  apiKey: string,
  modelId: string,
  baseURL: string | undefined,
): LanguageModel {
  const fetch = createSafeByokFetch();
  if (provider === "gemini") {
    const google = createGoogleGenerativeAI({ apiKey, fetch, ...(baseURL ? { baseURL } : {}) });
    return withDefaults(provider, modelId, google(modelId));
  }
  if (provider === "anthropic") {
    const url = baseURL ?? "https://api.anthropic.com/v1";
    return withDefaults(
      provider,
      modelId,
      createAnthropic({ apiKey, fetch, baseURL: url })(modelId),
    );
  }
  const url = baseURL ?? "https://api.openai.com/v1";
  return withDefaults(provider, modelId, createOpenAI({ apiKey, fetch, baseURL: url })(modelId));
}

export function createProviderModel(byok: ByokCredentials): LanguageModel {
  const { provider } = byok;
  const apiKey = byok.apiKey.trim();
  const modelId = byok.model?.trim() || resolveDefaultModelId(provider);
  const baseURL = resolveBaseUrl(byok.baseUrl);
  const compatible =
    provider === "openai_compatible" || (provider === "openai" && !isOfficialOpenAi(baseURL));
  return compatible
    ? createCompatibleModel(apiKey, modelId, baseURL ?? OPENAI_COMPATIBLE_DEFAULT_BASE_URL)
    : createFirstPartyModel(provider, apiKey, modelId, baseURL);
}

import { type ByokProvider, getDefaultModelId } from "@kanon/core";

export type ModelTier = "fast" | "reasoning";

export interface ModelPricingSpec {
  id: string;
  provider: ByokProvider;
  tier: ModelTier;
  inputUsdPer1M: number;
  outputUsdPer1M: number;
}

export const AI_MODEL_REGISTRY: readonly ModelPricingSpec[] = [
  {
    id: "gemini-3.8-flash",
    provider: "gemini",
    tier: "fast",
    inputUsdPer1M: 0.75,
    outputUsdPer1M: 3.75,
  },
  {
    id: "gemini-3.5-flash-lite",
    provider: "gemini",
    tier: "fast",
    inputUsdPer1M: 0.1,
    outputUsdPer1M: 0.4,
  },
  {
    id: "gemini-3.1-pro-preview",
    provider: "gemini",
    tier: "reasoning",
    inputUsdPer1M: 1.25,
    outputUsdPer1M: 10.0,
  },
  {
    id: "claude-sonnet-5-5",
    provider: "anthropic",
    tier: "fast",
    inputUsdPer1M: 2.0,
    outputUsdPer1M: 10.0,
  },
  {
    id: "claude-sonnet-5-6",
    provider: "anthropic",
    tier: "fast",
    inputUsdPer1M: 2.0,
    outputUsdPer1M: 10.0,
  },
  {
    id: "claude-haiku-5-5",
    provider: "anthropic",
    tier: "fast",
    inputUsdPer1M: 0.1,
    outputUsdPer1M: 0.5,
  },
  {
    id: "claude-opus-5-5",
    provider: "anthropic",
    tier: "reasoning",
    inputUsdPer1M: 4.0,
    outputUsdPer1M: 20.0,
  },
  {
    id: "claude-opus-5-6",
    provider: "anthropic",
    tier: "reasoning",
    inputUsdPer1M: 4.0,
    outputUsdPer1M: 20.0,
  },
  {
    id: "claude-fable-5-2",
    provider: "anthropic",
    tier: "reasoning",
    inputUsdPer1M: 8.0,
    outputUsdPer1M: 40.0,
  },
  {
    id: "gpt-5-mini",
    provider: "openai",
    tier: "fast",
    inputUsdPer1M: 0.25,
    outputUsdPer1M: 2.0,
  },
  {
    id: "gpt-5",
    provider: "openai",
    tier: "reasoning",
    inputUsdPer1M: 1.25,
    outputUsdPer1M: 10.0,
  },
  {
    id: "deepseek-flash",
    provider: "openai_compatible",
    tier: "fast",
    inputUsdPer1M: 0.3,
    outputUsdPer1M: 1.2,
  },
  {
    id: "deepseek-v4-pro",
    provider: "openai_compatible",
    tier: "reasoning",
    inputUsdPer1M: 1.32,
    outputUsdPer1M: 3.96,
  },
  {
    id: "qwen-plus",
    provider: "openai_compatible",
    tier: "fast",
    inputUsdPer1M: 0.4,
    outputUsdPer1M: 1.2,
  },
  {
    id: "qwen-flash",
    provider: "openai_compatible",
    tier: "fast",
    inputUsdPer1M: 0.05,
    outputUsdPer1M: 0.4,
  },
  {
    id: "qwen-max",
    provider: "openai_compatible",
    tier: "reasoning",
    inputUsdPer1M: 1.6,
    outputUsdPer1M: 6.4,
  },
  {
    id: "qwen3.7-plus",
    provider: "openai_compatible",
    tier: "fast",
    inputUsdPer1M: 0.4,
    outputUsdPer1M: 1.6,
  },
  {
    id: "qwen3.8-flash",
    provider: "openai_compatible",
    tier: "fast",
    inputUsdPer1M: 0.15,
    outputUsdPer1M: 0.47,
  },
  {
    id: "qwen4-max",
    provider: "openai_compatible",
    tier: "reasoning",
    inputUsdPer1M: 1.5,
    outputUsdPer1M: 4.5,
  },
];

const LEGACY_MODEL_PRICING: Readonly<
  Record<string, { inputUsdPer1M: number; outputUsdPer1M: number }>
> = {
  "deepseek-chat": { inputUsdPer1M: 0.3, outputUsdPer1M: 1.2 },
  "deepseek-reasoner": { inputUsdPer1M: 0.3, outputUsdPer1M: 1.2 },
  "gemini-2.5-flash": { inputUsdPer1M: 0.15, outputUsdPer1M: 0.6 },
  "gemini-2.5-pro": { inputUsdPer1M: 1.25, outputUsdPer1M: 10.0 },
  "claude-sonnet-4-6": { inputUsdPer1M: 3.0, outputUsdPer1M: 15.0 },
  "claude-opus-4-6": { inputUsdPer1M: 5.0, outputUsdPer1M: 25.0 },
  "claude-sonnet-4-5": { inputUsdPer1M: 3.0, outputUsdPer1M: 15.0 },
  "claude-opus-4-1": { inputUsdPer1M: 15.0, outputUsdPer1M: 75.0 },
  "gpt-4.1-mini": { inputUsdPer1M: 0.4, outputUsdPer1M: 1.6 },
  "gpt-4.1": { inputUsdPer1M: 2.0, outputUsdPer1M: 8.0 },
};

export function resolveDefaultModelId(provider: ByokProvider, tier: ModelTier = "fast"): string {
  const match = AI_MODEL_REGISTRY.find((m) => m.provider === provider && m.tier === tier);
  return match?.id ?? getDefaultModelId(provider);
}

export function estimateTokenCostUsdOrNull(params: {
  modelId: string;
  promptTokens: number;
  completionTokens: number;
}): number | null {
  const spec =
    AI_MODEL_REGISTRY.find((m) => m.id === params.modelId) ?? LEGACY_MODEL_PRICING[params.modelId];
  if (!spec) return null;
  const inRate = spec.inputUsdPer1M;
  const outRate = spec.outputUsdPer1M;
  const usd = (params.promptTokens * inRate + params.completionTokens * outRate) / 1_000_000;
  return Math.round(usd * 100_000) / 100_000;
}

export function estimateTokenCostUsd(
  params: Parameters<typeof estimateTokenCostUsdOrNull>[0],
): number {
  return estimateTokenCostUsdOrNull(params) ?? 0;
}

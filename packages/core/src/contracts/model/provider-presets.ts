export interface CompatibleProviderPreset {
  id: string;
  label: string;
  baseUrl: string;
  model: string;
}

export const COMPATIBLE_PROVIDER_PRESETS: readonly CompatibleProviderPreset[] = [
  {
    id: "deepseek",
    label: "DeepSeek",
    baseUrl: "https://api.deepseek.com/v1",
    model: "deepseek-flash",
  },
  {
    id: "qwen",
    label: "通义千问",
    baseUrl: "https://dashscope.aliyuncs.com/compatible-mode/v1",
    model: "qwen3.8-flash",
  },
  {
    id: "kimi",
    label: "Kimi",
    baseUrl: "https://api.moonshot.cn/v1",
    model: "kimi-k3.1-pro",
  },
  {
    id: "zhipu",
    label: "智谱 GLM",
    baseUrl: "https://open.bigmodel.cn/api/paas/v4",
    model: "glm-5.4",
  },
  {
    id: "siliconflow",
    label: "硅基流动",
    baseUrl: "https://api.siliconflow.cn/v1",
    model: "Pro/zai-org/GLM-5.1",
  },
  {
    id: "openrouter",
    label: "OpenRouter",
    baseUrl: "https://openrouter.ai/api/v1",
    model: "",
  },
];

export const OPENAI_COMPATIBLE_DEFAULT_BASE_URL = "https://api.deepseek.com/v1";

export function findCompatiblePreset(baseUrl: string): CompatibleProviderPreset | undefined {
  const normalized = baseUrl.trim().replace(/\/+$/, "");
  return COMPATIBLE_PROVIDER_PRESETS.find((p) => p.baseUrl === normalized);
}

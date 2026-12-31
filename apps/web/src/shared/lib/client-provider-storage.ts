import {
  type LocalByokConfig,
  LocalByokConfigSchema,
  type LocalMarketConfig,
  LocalMarketConfigSchema,
} from "@kanon/core";
import { z } from "zod";
import { parseValidatedJson, type SafeParseSchema } from "./kanon-stream";

export const BYOK_STORAGE_KEY = "kanon-byok-config";
export const MARKET_STORAGE_KEY = "kanon-market-provider-config";
const StoredMarketConfig = LocalMarketConfigSchema.extend({
  revision: z
    .string()
    .regex(/^[0-9-]{1,43}$/)
    .optional(),
});

export type KeyPersistence = "local" | "session";

export const KEY_PERSISTENCE_LABEL: Record<KeyPersistence, string> = {
  local: "保存在本机浏览器",
  session: "仅本次会话",
};

export const KEY_PERSISTENCE_HINT: Record<KeyPersistence, string> = {
  local:
    "密钥存于本浏览器 localStorage，退出登录时清除；页面脚本可读取，公共电脑请选「仅本次会话」。",
  session: "密钥存于本标签页 sessionStorage，关闭标签页或退出登录即清除。",
};

function storageFor(kind: KeyPersistence): Storage | null {
  if (typeof window === "undefined") return null;
  try {
    return kind === "session" ? window.sessionStorage : window.localStorage;
  } catch (err) {
    void err;
    return null;
  }
}

function readSecret<T>(
  key: string,
  schema: SafeParseSchema<T>,
): { value: T; persistence: KeyPersistence } | null {
  for (const persistence of ["session", "local"] as const) {
    try {
      const raw = storageFor(persistence)?.getItem(key);
      if (!raw) continue;
      const parsed = parseValidatedJson(raw, schema);
      if (parsed.ok) return { value: parsed.data, persistence };
    } catch (err) {
      void err;
    }
  }
  return null;
}

function removeSecret(key: string): boolean {
  let ok = true;
  for (const persistence of ["session", "local"] as const) {
    try {
      storageFor(persistence)?.removeItem(key);
    } catch (err) {
      void err;
      ok = false;
    }
  }
  return ok;
}

function writeSecret(key: string, payload: object, persistence: KeyPersistence): boolean {
  const target = storageFor(persistence);
  if (!target) return false;
  try {
    target.setItem(key, JSON.stringify(payload));
  } catch (err) {
    void err;
    return false;
  }
  try {
    storageFor(persistence === "local" ? "session" : "local")?.removeItem(key);
  } catch (err) {
    void err;
  }
  return true;
}

export function readByokConfig(): LocalByokConfig | null {
  return readSecret(BYOK_STORAGE_KEY, LocalByokConfigSchema)?.value ?? null;
}

export function readByokPersistence(): KeyPersistence {
  return readSecret(BYOK_STORAGE_KEY, LocalByokConfigSchema)?.persistence ?? "local";
}

export function writeByokConfig(
  config: LocalByokConfig | null,
  persistence: KeyPersistence = "local",
): boolean {
  if (typeof window === "undefined") return false;
  if (!config?.apiKey.trim()) return removeSecret(BYOK_STORAGE_KEY);
  const payload: LocalByokConfig = {
    provider: config.provider,
    apiKey: config.apiKey.trim(),
    ...(config.model?.trim() ? { model: config.model.trim() } : {}),
    ...(config.baseUrl?.trim() ? { baseUrl: config.baseUrl.trim() } : {}),
  };
  return writeSecret(BYOK_STORAGE_KEY, payload, persistence);
}

export function buildByokHeaders(): Record<string, string> {
  const cfg = readByokConfig();
  if (!cfg) return {};
  return {
    "x-kanon-ai-provider": cfg.provider,
    "x-kanon-ai-key": cfg.apiKey,
    ...(cfg.model ? { "x-kanon-ai-model": cfg.model } : {}),
    ...(cfg.baseUrl ? { "x-kanon-ai-base-url": cfg.baseUrl } : {}),
  };
}

export function readMarketConfig(): LocalMarketConfig | null {
  return readSecret(MARKET_STORAGE_KEY, LocalMarketConfigSchema)?.value ?? null;
}

export function readMarketPersistence(): KeyPersistence {
  return readSecret(MARKET_STORAGE_KEY, LocalMarketConfigSchema)?.persistence ?? "local";
}

export function writeMarketConfig(
  config: LocalMarketConfig | null,
  persistence: KeyPersistence = "local",
): boolean {
  if (typeof window === "undefined") return false;
  if (!config || (config.provider === "auto" && !config.apiKey.trim())) {
    return removeSecret(MARKET_STORAGE_KEY);
  }
  return writeSecret(
    MARKET_STORAGE_KEY,
    {
      provider: config.provider,
      apiKey: config.apiKey.trim(),
      revision: crypto.getRandomValues(new Uint32Array(4)).join("-"),
    },
    persistence,
  );
}

export function marketConfigFingerprint(): string {
  const cfg = readSecret(MARKET_STORAGE_KEY, StoredMarketConfig)?.value;
  return cfg ? `${cfg.provider}:${cfg.revision ?? "legacy"}` : "default";
}

export function buildMarketHeaders(): Record<string, string> {
  const cfg = readMarketConfig();
  if (!cfg) return {};
  const headers: Record<string, string> = { "x-kanon-market-provider": cfg.provider };
  if (cfg.apiKey.trim()) headers["x-kanon-market-key"] = cfg.apiKey.trim();
  return headers;
}

export function clearProviderSecrets(): boolean {
  const byok = removeSecret(BYOK_STORAGE_KEY);
  const market = removeSecret(MARKET_STORAGE_KEY);
  return byok && market;
}

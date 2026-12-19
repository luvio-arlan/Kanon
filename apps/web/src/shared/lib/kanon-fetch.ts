import { ApiErrorResponseSchema } from "@kanon/core";
import {
  handleSessionExpired,
  isSessionExpiry,
  SESSION_EXPIRED_MESSAGE,
} from "./account/session-expiry";
import {
  consumeSseBody,
  createIdleWatchdog,
  createSseParser,
  parseValidatedJson,
  type SafeParseSchema,
} from "./kanon-stream";
import { combineAbortSignals } from "./network/abort-signals";

export { parseValidatedJson, type SafeParseSchema };

export type KanonFetchResult<T> =
  | { ok: true; data: T; status: number }
  | { ok: false; error: string; status: number; code?: string; retryAfterSec?: number };

export const NETWORK_FAILURE_MESSAGE = "网络连接失败，请检查网络后重试";
export const OFFLINE_FAILURE_MESSAGE = "当前处于离线状态，恢复网络后再试";
export const DEFAULT_FETCH_TIMEOUT_MS = 30_000;
const DOWNLOAD_REVOKE_DELAY_MS = 60_000;

export function describeNetworkFailure(): { error: string; code: "OFFLINE" | "NETWORK" } {
  if (typeof navigator !== "undefined" && navigator.onLine === false) {
    return { error: OFFLINE_FAILURE_MESSAGE, code: "OFFLINE" };
  }
  return { error: NETWORK_FAILURE_MESSAGE, code: "NETWORK" };
}

export function parseRetryAfter(header: string | null, now = Date.now()): number | undefined {
  if (!header) return undefined;
  const seconds = Number(header.trim());
  if (Number.isFinite(seconds) && seconds >= 0) return Math.max(1, Math.ceil(seconds));
  const at = Date.parse(header);
  if (Number.isNaN(at)) return undefined;
  return Math.max(1, Math.ceil((at - now) / 1000));
}

function withRetryHint(message: string, retryAfterSec: number | undefined): string {
  if (!retryAfterSec || message.includes(`${retryAfterSec} 秒`)) return message;
  return `${message}（约 ${retryAfterSec} 秒后可重试）`;
}

function buildFetchError<T>(
  rawJson: unknown,
  res: Response,
  fallback: string,
  url: string,
): KanonFetchResult<T> {
  const errParsed = ApiErrorResponseSchema.safeParse(rawJson);
  const retryAfterSec =
    res.status === 429
      ? (parseRetryAfter(res.headers.get("retry-after")) ??
        (errParsed.success ? errParsed.data.retryAfterSec : undefined))
      : undefined;
  if (isSessionExpiry(url, res.status) && handleSessionExpired()) {
    return { ok: false, error: SESSION_EXPIRED_MESSAGE, status: 401, code: "SESSION_EXPIRED" };
  }
  const message = errParsed.success ? errParsed.data.error : fallback;
  return {
    ok: false,
    error: withRetryHint(message, retryAfterSec),
    status: res.status,
    code: errParsed.success ? errParsed.data.code : undefined,
    ...(retryAfterSec ? { retryAfterSec } : {}),
  };
}

function createFetchTimeout(timeoutMs: number) {
  if (!timeoutMs) return { controller: null, clear: () => undefined };
  const controller = new AbortController();
  const id = setTimeout(() => controller.abort(), timeoutMs);
  return { controller, clear: () => clearTimeout(id) };
}

async function decodeFetchResponse<T>(
  res: Response,
  schema: SafeParseSchema<T>,
  fallback: string,
  url: string,
): Promise<KanonFetchResult<T>> {
  const rawJson: unknown = await res.json().catch(() => null);
  if (!res.ok) return buildFetchError(rawJson, res, fallback, url);
  const parsed = schema.safeParse(rawJson);
  if (!parsed.success) {
    return { ok: false, error: "服务端返回数据格式异常", status: res.status };
  }
  return { ok: true, data: parsed.data, status: res.status };
}

export async function kanonFetch<T>(
  url: string,
  schema: SafeParseSchema<T>,
  options?: {
    method?: "GET" | "POST" | "PATCH" | "PUT" | "DELETE";
    body?: object;
    headers?: Record<string, string>;
    fallbackError?: string;
    timeoutMs?: number;
    signal?: AbortSignal;
    keepalive?: boolean;
  },
): Promise<KanonFetchResult<T>> {
  const fallback = options?.fallbackError ?? "请求失败，请重试";
  const timeout = createFetchTimeout(options?.timeoutMs ?? DEFAULT_FETCH_TIMEOUT_MS);
  try {
    const hasBody = options?.body !== undefined;
    const res = await fetch(url, {
      method: options?.method ?? "GET",
      headers: {
        ...(hasBody ? { "Content-Type": "application/json" } : {}),
        ...options?.headers,
      },
      body: hasBody ? JSON.stringify(options?.body) : undefined,
      signal: combineAbortSignals([timeout.controller?.signal, options?.signal]),
      keepalive: options?.keepalive,
    });
    return await decodeFetchResponse(res, schema, fallback, url);
  } catch (err) {
    void err;
    if (options?.signal?.aborted) {
      return { ok: false, error: "请求已取消", status: 0, code: "ABORTED" };
    }
    if (timeout.controller?.signal.aborted) {
      return { ok: false, error: "请求超时，请点击重试", status: 408, code: "TIMEOUT" };
    }
    return { ok: false, status: 0, ...describeNetworkFailure() };
  } finally {
    timeout.clear();
  }
}

function decodeRfc5987(value: string): string | null {
  const match = value.match(/^([\w-]+)'[^']*'(.+)$/);
  if (!match) return null;
  try {
    return decodeURIComponent(match[2] ?? "");
  } catch (err) {
    void err;
    return null;
  }
}

export function extractDownloadFilename(disposition: string | null, fallback: string): string {
  if (!disposition) return fallback;
  const extended = disposition.match(/filename\*\s*=\s*("?)([^";]+)\1/i)?.[2];
  const decoded = extended ? decodeRfc5987(extended.trim()) : null;
  if (decoded?.trim()) return decoded.trim();
  const plain =
    disposition.match(/filename\s*=\s*"([^"]+)"/i)?.[1] ??
    disposition.match(/filename\s*=\s*([^";]+)/i)?.[1];
  return plain?.trim() || fallback;
}

export function triggerBlobDownload(
  blob: Blob,
  filename: string,
  schedule: (task: () => void, ms: number) => unknown = setTimeout,
) {
  const objectUrl = URL.createObjectURL(blob);
  try {
    const link = document.createElement("a");
    link.href = objectUrl;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
  } finally {
    schedule(() => URL.revokeObjectURL(objectUrl), DOWNLOAD_REVOKE_DELAY_MS);
  }
}

export async function kanonDownloadFile(
  url: string,
  fallbackFilename: string,
): Promise<{ ok: true } | { ok: false; error: string; status: number }> {
  try {
    const res = await fetch(url, { credentials: "same-origin" });
    if (!res.ok) {
      const rawJson: unknown = await res.json().catch(() => null);
      const failed = buildFetchError(rawJson, res, "文件导出失败，请重试", url);
      return failed.ok
        ? { ok: false, error: "文件导出失败，请重试", status: res.status }
        : { ok: false, error: failed.error, status: failed.status };
    }
    const blob = await res.blob();
    const filename = extractDownloadFilename(
      res.headers.get("content-disposition"),
      fallbackFilename,
    );
    triggerBlobDownload(blob, filename);
    return { ok: true };
  } catch (err) {
    void err;
    return { ok: false, error: describeNetworkFailure().error, status: 0 };
  }
}

const STREAM_FAILURE_MESSAGE = "投研请求失败，请重试";
const STREAM_TIMEOUT_MESSAGE = "流式响应超时，请点击重试";

async function describeStreamFailure(res: Response, url: string): Promise<string> {
  const rawJson: unknown = await res.json().catch(() => null);
  const failed = buildFetchError(rawJson, res, STREAM_FAILURE_MESSAGE, url);
  return failed.ok ? STREAM_FAILURE_MESSAGE : failed.error;
}

export async function kanonStream<T>(
  url: string,
  schema: SafeParseSchema<T>,
  opts: {
    signal: AbortSignal;
    headers: Record<string, string>;
    body: object;
    idleTimeoutMs?: number;
    onEvent: (evt: T) => "stop" | undefined;
    onParseError?: (error: string) => void;
  },
) {
  const idle = createIdleWatchdog(opts.idleTimeoutMs ?? 65_000);
  const combined = combineAbortSignals([opts.signal, idle.signal]) ?? idle.signal;
  const timedOut = () => idle.signal.aborted && !opts.signal.aborted;
  try {
    const res = await fetch(url, {
      method: "POST",
      signal: combined,
      headers: { "Content-Type": "application/json", ...opts.headers },
      body: JSON.stringify(opts.body),
    });
    if (!res.ok || !res.body) return describeStreamFailure(res, url);
    await consumeSseBody(
      res.body,
      combined,
      idle.reset,
      createSseParser(schema, opts.onEvent, opts.onParseError),
    );
    return timedOut() ? STREAM_TIMEOUT_MESSAGE : null;
  } catch (err) {
    if (timedOut()) return STREAM_TIMEOUT_MESSAGE;
    if (!opts.signal.aborted) return describeNetworkFailure().error;
    throw err;
  } finally {
    idle.clear();
  }
}

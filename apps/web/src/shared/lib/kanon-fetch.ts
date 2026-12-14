import { ApiErrorResponseSchema } from "@kanon/core";

export interface SafeParseSchema<T> {
  safeParse: (
    input: unknown,
  ) =>
    | { success: true; data: T }
    | { success: false; error: { issues: readonly { message: string }[] } };
}

export type KanonFetchResult<T> =
  | { ok: true; data: T; status: number }
  | { ok: false; error: string; status: number; code?: string };

export function parseValidatedJson<T>(
  raw: string,
  schema: SafeParseSchema<T>,
): { ok: true; data: T } | { ok: false; error: string } {
  let candidate: unknown;
  try {
    candidate = JSON.parse(raw);
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "JSON 解析失败" };
  }
  const parsed = schema.safeParse(candidate);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "响应结构校验失败" };
  }
  return { ok: true, data: parsed.data };
}

function createSseParser<T>(schema: SafeParseSchema<T>, onEvent: (evt: T) => "stop" | undefined) {
  let data: string[] = [];
  let line = "";
  let afterCr = false;
  function consumeLine(text: string) {
    if (text.startsWith("data:")) data.push(text.slice(text[5] === " " ? 6 : 5));
    if (text === "data") data.push("");
    if (text || !data.length) return false;
    const parsed = parseValidatedJson(data.join("\n"), schema);
    data = [];
    return parsed.ok && onEvent(parsed.data) === "stop";
  }
  return (chunk: string) => {
    if (!chunk) return false;
    const text = afterCr ? chunk.replace(/^\n/, "") : chunk;
    afterCr = chunk.endsWith("\r");
    let start = 0;
    for (const match of text.matchAll(/\r\n|\r|\n/g)) {
      if (consumeLine(line + text.slice(start, match.index))) return true;
      line = "";
      start = match.index + match[0].length;
    }
    line += text.slice(start);
    return false;
  };
}

function buildFetchError<T>(
  rawJson: unknown,
  status: number,
  fallback: string,
): KanonFetchResult<T> {
  const errParsed = ApiErrorResponseSchema.safeParse(rawJson);
  return {
    ok: false,
    error: errParsed.success ? errParsed.data.error : fallback,
    status,
    code: errParsed.success ? errParsed.data.code : undefined,
  };
}

function createFetchTimeout(timeoutMs?: number) {
  if (!timeoutMs) return { controller: null, clear: () => undefined };
  const controller = new AbortController();
  const id = setTimeout(() => controller.abort(), timeoutMs);
  return { controller, clear: () => clearTimeout(id) };
}

async function decodeFetchResponse<T>(
  res: Response,
  schema: SafeParseSchema<T>,
  fallback: string,
): Promise<KanonFetchResult<T>> {
  const rawJson: unknown = await res.json().catch(() => null);
  if (!res.ok) return buildFetchError(rawJson, res.status, fallback);
  const parsed = schema.safeParse(rawJson);
  if (!parsed.success) {
    return { ok: false, error: "服务端返回数据格式异常", status: res.status };
  }
  return { ok: true, data: parsed.data, status: res.status };
}

function resolveAbortSignal(
  timeoutSignal: AbortSignal | undefined,
  externalSignal: AbortSignal | undefined,
): AbortSignal | undefined {
  if (timeoutSignal && externalSignal) return AbortSignal.any([timeoutSignal, externalSignal]);
  return timeoutSignal ?? externalSignal;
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
  const timeout = createFetchTimeout(options?.timeoutMs);
  try {
    const hasBody = options?.body !== undefined;
    const res = await fetch(url, {
      method: options?.method ?? "GET",
      headers: {
        ...(hasBody ? { "Content-Type": "application/json" } : {}),
        ...options?.headers,
      },
      body: hasBody ? JSON.stringify(options?.body) : undefined,
      signal: resolveAbortSignal(timeout.controller?.signal, options?.signal),
      keepalive: options?.keepalive,
    });
    return await decodeFetchResponse(res, schema, fallback);
  } catch (err) {
    if (options?.signal?.aborted) {
      return { ok: false, error: "请求已取消", status: 0, code: "ABORTED" };
    }
    if (timeout.controller?.signal.aborted) {
      return { ok: false, error: "请求超时，请点击重试", status: 408 };
    }
    return { ok: false, error: err instanceof Error ? err.message : fallback, status: 0 };
  } finally {
    timeout.clear();
  }
}

function extractDownloadFilename(disposition: string | null, fallback: string): string {
  const match = disposition?.match(/filename="([^"]+)"/i);
  return match?.[1]?.trim() || fallback;
}

function triggerBlobDownload(blob: Blob, filename: string) {
  const objectUrl = URL.createObjectURL(blob);
  try {
    const link = document.createElement("a");
    link.href = objectUrl;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
  } finally {
    URL.revokeObjectURL(objectUrl);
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
      const parsed = ApiErrorResponseSchema.safeParse(rawJson);
      return {
        ok: false,
        error: parsed.success ? parsed.data.error : "文件导出失败，请重试",
        status: res.status,
      };
    }
    const blob = await res.blob();
    const filename = extractDownloadFilename(
      res.headers.get("content-disposition"),
      fallbackFilename,
    );
    triggerBlobDownload(blob, filename);
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "文件导出失败", status: 0 };
  }
}

export async function kanonStream<T>(
  url: string,
  schema: SafeParseSchema<T>,
  opts: {
    signal: AbortSignal;
    headers: Record<string, string>;
    body: object;
    onEvent: (evt: T) => "stop" | undefined;
  },
) {
  const res = await fetch(url, {
    method: "POST",
    signal: opts.signal,
    headers: { "Content-Type": "application/json", ...opts.headers },
    body: JSON.stringify(opts.body),
  });
  if (!res.ok || !res.body) {
    const parsed = ApiErrorResponseSchema.safeParse(await res.json().catch(() => null));
    return parsed.success ? parsed.data.error : "投研请求失败，请重试";
  }
  const reader = res.body.getReader();

  const decoder = new TextDecoder();
  const parse = createSseParser(schema, opts.onEvent);
  try {
    while (!opts.signal.aborted) {
      const { done, value } = await reader.read();
      if (opts.signal.aborted) break;
      if (done) {
        parse(`${decoder.decode()}\n\n`);
        break;
      }
      if (parse(decoder.decode(value, { stream: true }))) break;
    }
  } finally {
    void reader.cancel().catch(() => undefined);
    reader.releaseLock();
  }
  return null;
}

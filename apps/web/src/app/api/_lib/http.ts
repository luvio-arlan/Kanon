import { NextResponse } from "next/server";
import type { ZodType } from "zod";
import { generateRequestId, logStructuredApiEvent } from "./logger";

interface ValidationIssueLike {
  path: readonly PropertyKey[];
  message: string;
}

const VALID_REQUEST_ID_RE = /^[A-Za-z0-9_-]{8,64}$/;

export function resolveRequestId(request?: Request): string {
  const raw = request?.headers.get("x-request-id")?.trim();
  if (raw && VALID_REQUEST_ID_RE.test(raw)) return raw;
  return generateRequestId();
}

export function apiHeaders(
  startedAt: number,
  requestId = generateRequestId(),
): Record<string, string> {
  const durationMs = Math.max(0, Math.round(performance.now() - startedAt));
  return {
    "Cache-Control": "no-store",
    "X-Kanon-Duration-Ms": String(durationMs),
    "X-Request-Id": requestId,
  };
}

export function jsonOk<T>(data: T, startedAt: number, status = 200, requestId?: string) {
  return NextResponse.json(data, { status, headers: apiHeaders(startedAt, requestId) });
}

export function jsonError(
  message: string,
  status: number,
  startedAt: number,
  code?: string,
  requestId = generateRequestId(),
) {
  const durationMs = Math.max(0, Math.round(performance.now() - startedAt));
  if (status >= 500) {
    logStructuredApiEvent({ level: "error", requestId, status, durationMs, code, message });
  }
  const body = code ? { error: message, code, requestId } : { error: message, requestId };
  return NextResponse.json(body, { status, headers: apiHeaders(startedAt, requestId) });
}

export function jsonRateLimited(
  message: string,
  retryAfterSec: number,
  startedAt: number,
  code = "RATE_LIMITED",
) {
  const requestId = generateRequestId();
  const res = NextResponse.json(
    { error: message, code, requestId, retryAfterSec },
    { status: 429, headers: apiHeaders(startedAt, requestId) },
  );
  res.headers.set("Retry-After", String(retryAfterSec));
  return res;
}

const DEFAULT_MAX_JSON_BYTES = 256 * 1024;

async function readRequestTextBounded(
  request: Request,
  maxBytes: number,
  startedAt: number,
): Promise<{ ok: true; text: string } | { ok: false; response: NextResponse }> {
  if (!request.body) {
    const rawText = await request.text();
    if (Buffer.byteLength(rawText, "utf8") > maxBytes) {
      return {
        ok: false,
        response: jsonError("请求体体积超出安全上限。", 413, startedAt, "PAYLOAD_TOO_LARGE"),
      };
    }
    return { ok: true, text: rawText };
  }
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > maxBytes) {
      try {
        await reader.cancel();
      } catch (err) {
        void err;
      }
      return {
        ok: false,
        response: jsonError("请求体体积超出安全上限。", 413, startedAt, "PAYLOAD_TOO_LARGE"),
      };
    }
    chunks.push(value);
  }
  return { ok: true, text: Buffer.concat(chunks, total).toString("utf8") };
}

export async function readJsonBody(
  request: Request,
  startedAt: number,
  maxBytes: number = DEFAULT_MAX_JSON_BYTES,
): Promise<{ ok: true; data: unknown } | { ok: false; response: NextResponse }> {
  const contentType = request.headers.get("content-type")?.trim().toLowerCase();
  if (contentType && !contentType.includes("application/json") && !contentType.includes("+json")) {
    return {
      ok: false,
      response: jsonError(
        "请求须使用 application/json 格式。",
        415,
        startedAt,
        "UNSUPPORTED_MEDIA",
      ),
    };
  }
  // @kanon-validated: HTTP content-length header byte-limit guard
  const declaredLen = Number(request.headers.get("content-length"));
  if (Number.isFinite(declaredLen) && declaredLen > maxBytes) {
    return {
      ok: false,
      response: jsonError("请求体体积超出安全上限。", 413, startedAt, "PAYLOAD_TOO_LARGE"),
    };
  }
  try {
    const body = await readRequestTextBounded(request, maxBytes, startedAt);
    if (!body.ok) return body;
    const parsed: unknown = JSON.parse(body.text);
    return { ok: true, data: parsed };
  } catch (err) {
    void err;
    return { ok: false, response: jsonError("请求体不是合法 JSON。", 400, startedAt, "BAD_JSON") };
  }
}

export function formatZodError(
  error: { issues: readonly ValidationIssueLike[] },
  fallback: string,
): string {
  const issue = error.issues[0];
  if (!issue) return fallback;
  const path = issue.path.map(String).join(".");
  if (HAN_CHARACTER_RE.test(issue.message))
    return path ? `${path}: ${issue.message}` : issue.message;
  return path ? `${fallback}（字段：${path}）` : fallback;
}

const HAN_CHARACTER_RE = /\p{Script=Han}/u;

export function jsonValidationError(
  error: { issues: readonly ValidationIssueLike[] },
  fallback: string,
  startedAt: number,
  code = "INVALID_INPUT",
) {
  return jsonError(formatZodError(error, fallback), 400, startedAt, code);
}

export const INTERNAL_ERROR_MESSAGE = "服务器处理失败，请稍后重试。";

export function jsonUnexpectedError(err: unknown, startedAt: number, route: string) {
  const requestId = generateRequestId();
  logStructuredApiEvent({
    level: "error",
    requestId,
    route,
    status: 500,
    durationMs: Math.max(0, Math.round(performance.now() - startedAt)),
    code: "INTERNAL_ERROR",
    message: err instanceof Error ? `${err.name}: ${err.message}` : String(err),
  });
  const body = { error: INTERNAL_ERROR_MESSAGE, code: "INTERNAL_ERROR", requestId };
  return NextResponse.json(body, { status: 500, headers: apiHeaders(startedAt, requestId) });
}

export function isUniqueConstraintError(err: unknown): boolean {
  let current: unknown = err;
  for (let depth = 0; depth < 4 && current && typeof current === "object"; depth += 1) {
    const record = current as { code?: unknown; message?: unknown; cause?: unknown };
    if (record.code === "23505") return true;
    if (typeof record.message === "string") {
      const msg = record.message.toLowerCase();
      if (msg.includes("unique") || msg.includes("duplicate key")) return true;
    }
    current = record.cause;
  }
  return false;
}

export async function readValidatedBody<T>(
  request: Request,
  startedAt: number,
  schema: ZodType<T>,
  fallback: string,
  maxBytes?: number,
) {
  const body = await readJsonBody(request, startedAt, maxBytes);
  if (!body.ok) return body;
  const parsed = schema.safeParse(body.data);
  if (!parsed.success)
    return {
      ok: false as const,
      response: jsonError(formatZodError(parsed.error, fallback), 400, startedAt, "INVALID"),
    };
  return { ok: true as const, data: parsed.data };
}

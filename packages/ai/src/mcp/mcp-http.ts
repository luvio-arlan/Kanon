import { createSafeByokFetch, sanitizeProviderBaseUrl } from "../copilot/safe-provider-fetch";

const MAX_RESPONSE_BYTES = 1_500_000;
export const MCP_REQUEST_TIMEOUT_MS = 12_000;

export type McpFailureKind = "auth" | "network" | "protocol";

export class McpRequestError extends Error {
  readonly kind: McpFailureKind;
  readonly wwwAuthenticate: string | null;

  constructor(kind: McpFailureKind, message: string, wwwAuthenticate: string | null = null) {
    super(message);
    this.name = "McpRequestError";
    this.kind = kind;
    this.wwwAuthenticate = wwwAuthenticate;
  }
}

export function safeMcpEndpoint(raw: unknown): string | null {
  if (typeof raw !== "string" || !sanitizeProviderBaseUrl(raw)) return null;
  return new URL(raw.trim()).toString();
}

export function safeAuthorizeEndpoint(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const [base = ""] = raw.trim().split("?", 1);
  return safeMcpEndpoint(base) ? new URL(raw.trim()).toString() : null;
}

export async function mcpFetch(
  url: string,
  init: RequestInit,
  signal?: AbortSignal,
): Promise<Response> {
  const timeout = AbortSignal.timeout(MCP_REQUEST_TIMEOUT_MS);
  try {
    return await createSafeByokFetch()(url, {
      ...init,
      signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
    });
  } catch (err) {
    throw new McpRequestError(
      "network",
      timeout.aborted
        ? "MCP 服务响应超时。"
        : err instanceof Error && err.message.startsWith("Blocked")
          ? "服务地址指向内网或受限主机，已拦截。"
          : "无法连接到该 MCP 服务，请检查地址。",
    );
  }
}

async function* readChunks(res: Response): AsyncGenerator<string> {
  if (!res.body) return;
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > MAX_RESPONSE_BYTES) {
        throw new McpRequestError("protocol", "MCP 服务返回内容过大，已中止。");
      }
      yield decoder.decode(value, { stream: true });
    }
  } finally {
    await reader.cancel().catch(() => undefined);
  }
}

export async function readCappedText(res: Response): Promise<string> {
  let text = "";
  for await (const chunk of readChunks(res)) text += chunk;
  return text;
}

export async function readCappedJson(res: Response): Promise<Record<string, unknown>> {
  const text = await readCappedText(res);
  try {
    const parsed: unknown = JSON.parse(text);
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
  } catch (err) {
    void err;
  }
  throw new McpRequestError("protocol", "MCP 服务返回了无法识别的内容。");
}

function eventData(block: string): string {
  return block
    .split("\n")
    .filter((line) => line.startsWith("data:"))
    .map((line) => line.slice(5).trimStart())
    .join("\n");
}

export async function readSseMessage(
  res: Response,
  matches: (message: Record<string, unknown>) => boolean,
): Promise<Record<string, unknown>> {
  let buffer = "";
  for await (const chunk of readChunks(res)) {
    buffer = (buffer + chunk).replace(/\r\n/g, "\n");
    const blocks = buffer.split("\n\n");
    buffer = blocks.pop() ?? "";
    for (const block of blocks) {
      const message = parseObject(eventData(block));
      if (message && matches(message)) return message;
    }
  }
  const last = parseObject(eventData(buffer));
  if (last && matches(last)) return last;
  throw new McpRequestError("protocol", "MCP 服务没有返回结果。");
}

function parseObject(raw: string): Record<string, unknown> | null {
  if (!raw) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? (parsed as Record<string, unknown>) : null;
  } catch (err) {
    void err;
    return null;
  }
}

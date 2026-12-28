import { MCP_TOOL_LIMIT, MCP_TOOL_NAME_MAX, type McpRemoteTool } from "@kanon/core";
import { z } from "zod";
import { McpRequestError, mcpFetch, readCappedJson, readSseMessage } from "./mcp-http";

const PROTOCOL_VERSION = "2025-06-18";
const MAX_SCHEMA_CHARS = 12_000;

export interface McpEndpoint {
  url: string;
  accessToken?: string;
}

export interface McpSession {
  serverName: string;
  listTools: () => Promise<McpRemoteTool[]>;
  callTool: (name: string, args: Record<string, unknown>) => Promise<McpCallResult>;
}

export interface McpCallResult {
  text: string;
  isError: boolean;
}

const InitializeSchema = z.object({
  protocolVersion: z.string().min(1),
  serverInfo: z.object({ name: z.string().min(1) }).optional(),
});

const ToolListSchema = z.object({
  tools: z.array(
    z.object({
      name: z.string().min(1),
      description: z.string().optional(),
      inputSchema: z.record(z.string(), z.unknown()).optional(),
      annotations: z.object({ readOnlyHint: z.boolean().optional() }).optional(),
    }),
  ),
});

const CallResultSchema = z.object({
  content: z.array(z.looseObject({ type: z.string(), text: z.string().optional() })).default([]),
  structuredContent: z.unknown().optional(),
  isError: z.boolean().optional(),
});

function toRemoteTool(raw: z.infer<typeof ToolListSchema>["tools"][number]): McpRemoteTool | null {
  const inputSchema = raw.inputSchema ?? { type: "object", properties: {} };
  if (raw.name.length > MCP_TOOL_NAME_MAX) return null;
  if (JSON.stringify(inputSchema).length > MAX_SCHEMA_CHARS) return null;
  const readOnly = raw.annotations?.readOnlyHint === true;
  return {
    name: raw.name,
    description: (raw.description ?? "").trim().slice(0, 600),
    inputSchema,
    readOnly,
    allowed: readOnly,
  };
}

function parseResult<T>(schema: z.ZodType<T>, result: unknown): T {
  const parsed = schema.safeParse(result);
  if (!parsed.success) throw new McpRequestError("protocol", "MCP 服务返回了无法识别的内容。");
  return parsed.data;
}

class HttpSession {
  private sessionId: string | null = null;
  private version: string | null = null;
  private nextId = 0;

  constructor(
    private readonly endpoint: McpEndpoint,
    private readonly signal?: AbortSignal,
  ) {}

  private headers(): Record<string, string> {
    return {
      "Content-Type": "application/json",
      Accept: "application/json, text/event-stream",
      ...(this.endpoint.accessToken
        ? { Authorization: `Bearer ${this.endpoint.accessToken}` }
        : {}),
      ...(this.sessionId ? { "Mcp-Session-Id": this.sessionId } : {}),
      ...(this.version ? { "MCP-Protocol-Version": this.version } : {}),
    };
  }

  private async post(body: object): Promise<Response> {
    const res = await mcpFetch(
      this.endpoint.url,
      { method: "POST", headers: this.headers(), body: JSON.stringify(body) },
      this.signal,
    );
    if (res.status === 401 || res.status === 403) {
      throw new McpRequestError(
        "auth",
        "该 MCP 服务需要授权，或令牌已失效。",
        res.headers.get("www-authenticate"),
      );
    }
    if (!res.ok) throw new McpRequestError("protocol", `MCP 服务返回错误（${res.status}）。`);
    this.sessionId = res.headers.get("mcp-session-id") ?? this.sessionId;
    return res;
  }

  async request(method: string, params: Record<string, unknown>): Promise<unknown> {
    this.nextId += 1;
    const id = this.nextId;
    const res = await this.post({ jsonrpc: "2.0", id, method, params });
    const streamed = res.headers.get("content-type")?.includes("text/event-stream");
    const message = streamed
      ? await readSseMessage(res, (m) => m.id === id)
      : await readCappedJson(res);
    if (message.error) throw new McpRequestError("protocol", `MCP 服务拒绝了 ${method} 请求。`);
    return message.result;
  }

  async handshake(): Promise<string> {
    const result = parseResult(
      InitializeSchema,
      await this.request("initialize", {
        protocolVersion: PROTOCOL_VERSION,
        capabilities: {},
        clientInfo: { name: "kanon", version: "3.0.0" },
      }),
    );
    this.version = result.protocolVersion;
    const ack = await this.post({ jsonrpc: "2.0", method: "notifications/initialized" });
    await ack.body?.cancel().catch(() => undefined);
    return result.serverInfo?.name.slice(0, 80) ?? "MCP Server";
  }
}

export async function openMcpSession(
  endpoint: McpEndpoint,
  signal?: AbortSignal,
): Promise<McpSession> {
  const http = new HttpSession(endpoint, signal);
  const serverName = await http.handshake();
  return {
    serverName,
    listTools: async () => {
      const { tools } = parseResult(ToolListSchema, await http.request("tools/list", {}));
      return tools
        .map(toRemoteTool)
        .filter((tool) => tool !== null)
        .slice(0, MCP_TOOL_LIMIT);
    },
    callTool: async (name, args) => {
      const result = parseResult(
        CallResultSchema,
        await http.request("tools/call", { name, arguments: args }),
      );
      const text = result.content
        .flatMap((part) => (part.type === "text" && part.text ? [part.text] : []))
        .join("\n");
      const structured = result.structuredContent ? JSON.stringify(result.structuredContent) : "";
      return { text: text || structured, isError: result.isError === true };
    },
  };
}

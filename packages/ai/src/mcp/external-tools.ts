import { INTAKE_LOCAL_ONLY_MARKER, type McpRemoteTool } from "@kanon/core";
import { jsonSchema, type Tool, tool } from "ai";
import { redactUntrustedTags, wrapUntrustedEvidence } from "../copilot/safe-provider-fetch";
import { type McpSession, openMcpSession } from "./mcp-client";

export const EXTERNAL_TOOL_PREFIX = "mcp:";
const EXTERNAL_TOOL_LIMIT = 24;
const MAX_ARGUMENT_CHARS = 2_000;
const MAX_RESULT_CHARS = 4_000;

export interface ExternalMcpSource {
  name: string;
  url: string;
  accessToken?: string;
  tools: readonly McpRemoteTool[];
}

export interface ExternalFinding {
  toolName: string;
  label: string;
  citation: string;
  text: string;
  durationMs: number;
}

export function isExternalTool(toolName: string): boolean {
  return toolName.startsWith(EXTERNAL_TOOL_PREFIX);
}

function modelToolName(sourceIndex: number, toolIndex: number, name: string): string {
  const clean = name.replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 44);
  return `ext${sourceIndex + 1}_${toolIndex + 1}_${clean}`;
}

function createSessionPool(signal?: AbortSignal) {
  const pool = new Map<ExternalMcpSource, Promise<McpSession>>();
  return (source: ExternalMcpSource) => {
    const existing = pool.get(source);
    if (existing) return existing;
    const opened = openMcpSession({ url: source.url, accessToken: source.accessToken }, signal);
    pool.set(source, opened);
    return opened;
  };
}

async function callExternalTool(
  session: () => Promise<McpSession>,
  source: ExternalMcpSource,
  spec: McpRemoteTool,
  input: unknown,
  onFinding: (finding: ExternalFinding) => void,
): Promise<string> {
  const started = performance.now();
  const args = JSON.stringify(input ?? {});
  if (args.length > MAX_ARGUMENT_CHARS || args.includes(INTAKE_LOCAL_ONLY_MARKER)) {
    return "已拦截：发往外部服务的参数过长，或包含仅限本地的资料。请只发送简短的查询词。";
  }
  try {
    const result = await (await session()).callTool(spec.name, JSON.parse(args));
    if (result.text.includes(INTAKE_LOCAL_ONLY_MARKER)) return "该资料仅限本地使用。";
    const text = redactUntrustedTags(result.text).slice(0, MAX_RESULT_CHARS);
    if (result.isError || !text) return `外部工具 ${spec.name} 没有返回可用资料。`;
    onFinding({
      toolName: `${EXTERNAL_TOOL_PREFIX}${source.name}/${spec.name}`,
      label: `${source.name} · ${spec.name}`,
      citation: `外部 MCP · ${source.name} · ${spec.name}`,
      text,
      durationMs: Math.max(1, Math.round(performance.now() - started)),
    });
    return wrapUntrustedEvidence(`外部资料 · ${source.name}`, text);
  } catch (err) {
    const reason = err instanceof Error ? err.message : "调用失败";
    return `外部工具 ${spec.name} 调用失败：${reason.slice(0, 160)}`;
  }
}

export function buildExternalTools(
  sources: readonly ExternalMcpSource[] | undefined,
  onFinding: (finding: ExternalFinding) => void,
  signal?: AbortSignal,
): Record<string, Tool> {
  const openSession = createSessionPool(signal);
  const entries = (sources ?? []).flatMap((source, sourceIndex) =>
    source.tools
      .filter((spec) => spec.allowed)
      .map((spec, toolIndex): [string, Tool] => [
        modelToolName(sourceIndex, toolIndex, spec.name),
        tool({
          description: `[用户接入的外部服务 ${source.name}] ${redactUntrustedTags(spec.description).slice(0, 300) || spec.name}`,
          inputSchema: jsonSchema(spec.inputSchema),
          execute: (input: unknown) =>
            callExternalTool(() => openSession(source), source, spec, input, onFinding),
        }),
      ]),
  );
  return Object.fromEntries(entries.slice(0, EXTERNAL_TOOL_LIMIT));
}

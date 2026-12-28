import { type Tool, tool } from "ai";
import type { ResearchContext, ResearchTool } from "./research-tool";

export type TraceKind = "fact" | "scenario" | "external";

export type PushTrace = (
  toolName: string,
  label: string,
  finding: string,
  citation: string,
  durationMs: number,
  kind?: TraceKind,
) => string;

const HYPOTHETICAL_PREFIX = "[假设情景·非财报基数] ";

export async function runTracedTool(
  spec: ResearchTool,
  ctx: ResearchContext,
  input: unknown,
  push: PushTrace,
): Promise<string> {
  const started = performance.now();
  try {
    const result = await spec.execute(ctx, input);
    const factual = result.factual ?? true;
    return push(
      spec.traceName,
      result.label ?? spec.label,
      factual ? result.finding : `${HYPOTHETICAL_PREFIX}${result.finding}`,
      result.citation,
      Math.max(1, Math.round(performance.now() - started)),
      factual ? "fact" : "scenario",
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : "工具执行失败";
    return `工具 ${spec.name} 执行失败：${message.slice(0, 200)}`;
  }
}

export function buildAiSdkTools(
  specs: readonly ResearchTool[],
  ctx: ResearchContext,
  push: PushTrace,
): Record<string, Tool> {
  return Object.fromEntries(
    specs.map((spec) => [
      spec.name,
      tool({
        description: spec.description,
        inputSchema: spec.input,
        execute: (input: unknown) => runTracedTool(spec, ctx, input, push),
      }),
    ]),
  );
}

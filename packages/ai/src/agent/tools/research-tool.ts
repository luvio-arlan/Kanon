import type { MarketQuoteSnapshot, SavedAgentRun, ThesisRevision } from "@kanon/core";
import type { z } from "zod";
import type { AutonomousIcContext } from "../ic-context-packets";
import type { ResearchToolOutput } from "../types";

export interface ResearchContext extends AutonomousIcContext {
  revisions?: readonly ThesisRevision[];
  marketQuote?: MarketQuoteSnapshot | null;
  priorRun?: SavedAgentRun | null;
}

export interface ResearchToolResult extends ResearchToolOutput {
  label?: string;
  factual?: boolean;
}

type ResearchToolInput = z.ZodObject<z.ZodRawShape>;

interface ResearchToolSpec<I extends ResearchToolInput> {
  name: string;
  traceName?: string;
  label: string;
  description: string;
  input: I;
  pipeline?: boolean;
  run: (
    ctx: ResearchContext,
    input: z.infer<I>,
  ) => ResearchToolResult | Promise<ResearchToolResult>;
}

export interface ResearchTool {
  name: string;
  traceName: string;
  label: string;
  description: string;
  input: ResearchToolInput;
  pipeline: boolean;
  execute: (ctx: ResearchContext, rawInput: unknown) => Promise<ResearchToolResult>;
}

export function defineResearchTool<I extends ResearchToolInput>(
  spec: ResearchToolSpec<I>,
): ResearchTool {
  return {
    name: spec.name,
    traceName: spec.traceName ?? `agent_${spec.name}`,
    label: spec.label,
    description: spec.description,
    input: spec.input,
    pipeline: spec.pipeline ?? false,
    execute: async (ctx, rawInput) => spec.run(ctx, spec.input.parse(rawInput ?? {})),
  };
}

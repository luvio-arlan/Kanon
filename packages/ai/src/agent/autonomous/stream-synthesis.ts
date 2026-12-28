import { AgentPartialSynthesisSchema } from "@kanon/core";
import { type LanguageModel, Output, streamText } from "ai";
import {
  type AutonomousIcContext,
  buildFullDossierContext,
  buildLocalSynthesis,
  synthesisPrompt,
} from "../ic-context-packets";
import { proposalSources } from "../proposal-grounding";
import type { AgentStreamEvent, AgentTraceStep } from "../types";
import {
  addTokenUsage,
  collectStreamUsage,
  type IcSynthesisResult,
  IcSynthesisSchema,
  repairSynthesisIfNeeded,
  SYNTHESIS_MAX_OUTPUT_TOKENS,
  SYNTHESIS_SYSTEM,
  SYNTHESIS_TIMEOUT_MS,
  synthesisFallbackReason,
  type TokenUsage,
} from "./ic-synthesis-repair";

export type ReportUsage = (usage: TokenUsage) => void;

export type SynthesisOutcome = {
  engine: "vercel-ai-sdk" | "grounded-local";
  fallbackReason?: string;
  synth: IcSynthesisResult;
  dossier?: string;
  rawFindingsByStep?: ReadonlyMap<number, string>;
};

function startSynthesisStream(
  model: LanguageModel,
  prompt: string,
  onFailure: (error: unknown) => void,
  abortSignal?: AbortSignal,
) {
  return streamText({
    model,
    output: Output.object({ schema: IcSynthesisSchema }),
    maxOutputTokens: SYNTHESIS_MAX_OUTPUT_TOKENS,
    maxRetries: 1,
    onError: ({ error }) => onFailure(error),
    abortSignal: abortSignal
      ? AbortSignal.any([abortSignal, AbortSignal.timeout(SYNTHESIS_TIMEOUT_MS)])
      : AbortSignal.timeout(SYNTHESIS_TIMEOUT_MS),
    system: SYNTHESIS_SYSTEM,
    prompt,
  });
}

interface SynthesisInput {
  model: LanguageModel;
  ctx: AutonomousIcContext;
  traces: readonly AgentTraceStep[];
  investigationSummary: string;
  rawFindingsByStep: ReadonlyMap<number, string>;
  report: ReportUsage;
  abortSignal?: AbortSignal;
}

function localOutcome({ ctx, traces }: SynthesisInput, fallbackReason?: string): SynthesisOutcome {
  return {
    engine: "grounded-local",
    ...(fallbackReason ? { fallbackReason } : {}),
    synth: buildLocalSynthesis(ctx.thesis, traces, ctx.secSnapshot),
  };
}

export async function* streamLlmSynthesis(
  input: SynthesisInput,
): AsyncGenerator<AgentStreamEvent, SynthesisOutcome> {
  const { model, ctx, traces, rawFindingsByStep, report, abortSignal } = input;
  const dossier = buildFullDossierContext(ctx, { wrapLeafPackets: false });
  const prompt = synthesisPrompt(dossier, traces, input.investigationSummary, rawFindingsByStep);
  let failure: unknown;
  try {
    const stream = startSynthesisStream(
      model,
      prompt,
      (error) => {
        failure = error;
      },
      abortSignal,
    );
    for await (const partial of stream.partialOutputStream) {
      if (abortSignal?.aborted) break;
      yield {
        type: "synthesis_partial",
        partial: AgentPartialSynthesisSchema.parse({ ...partial, engine: "vercel-ai-sdk" }),
      };
    }
    const baseUsage = await collectStreamUsage(stream.usage);
    if (baseUsage.promptTokens + baseUsage.completionTokens > 0) report(baseUsage);
    if (abortSignal?.aborted) return localOutcome(input);
    const sources = proposalSources(dossier, traces, rawFindingsByStep);
    const fixed = await repairSynthesisIfNeeded({
      model,
      synth: await stream.output,
      prompt,
      sources,
      abortSignal,
    });
    if (fixed.usage.promptTokens + fixed.usage.completionTokens > 0) {
      report(addTokenUsage(baseUsage, fixed.usage));
    }
    return { engine: "vercel-ai-sdk", synth: fixed.synth, dossier, rawFindingsByStep };
  } catch (err) {
    return localOutcome(input, synthesisFallbackReason(failure ?? err));
  }
}

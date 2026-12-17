import {
  AgentPartialSynthesisSchema,
  type MarketQuoteSnapshot,
  type SavedAgentRun,
  type ThesisRevision,
} from "@kanon/core";
import { type LanguageModel, Output, streamText } from "ai";
import { type ByokCredentials, resolveByokModel } from "../copilot/run-copilot";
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
} from "./autonomous/ic-synthesis-repair";
import { runAutonomousIcInvestigation } from "./autonomous-ic";
import {
  type AutonomousIcContext,
  buildFullDossierContext,
  buildLocalSynthesis,
  computeConvictionScore,
  synthesisPrompt,
} from "./ic-context-packets";
import {
  mergeGroundedProposals,
  proposalSources,
  verifyBriefingGrounding,
} from "./proposal-grounding";
import { PIPELINE_TOOL_SEQUENCE } from "./tools/catalog";
import type { ResearchContext, ResearchTool } from "./tools/research-tool";
import { createTraceChannel } from "./trace-channel";
import {
  type AgentBriefing,
  AgentBriefingSchema,
  type AgentProposal,
  type AgentStreamEvent,
  type AgentTraceStep,
} from "./types";

type ReportUsage = (usage: TokenUsage) => void;

type SynthesisOutcome = {
  engine: "vercel-ai-sdk" | "grounded-local";
  fallbackReason?: string;
  synth: IcSynthesisResult;
  dossier?: string;
  rawFindingsByStep?: ReadonlyMap<number, string>;
};

function startSynthesisStream(model: LanguageModel, prompt: string, abortSignal?: AbortSignal) {
  return streamText({
    model,
    output: Output.object({ schema: IcSynthesisSchema }),
    maxOutputTokens: SYNTHESIS_MAX_OUTPUT_TOKENS,
    maxRetries: 1,
    abortSignal: abortSignal
      ? AbortSignal.any([abortSignal, AbortSignal.timeout(SYNTHESIS_TIMEOUT_MS)])
      : AbortSignal.timeout(SYNTHESIS_TIMEOUT_MS),
    system: SYNTHESIS_SYSTEM,
    prompt,
  });
}

async function* streamLlmSynthesis(
  model: LanguageModel,
  ctx: AutonomousIcContext,
  traces: readonly AgentTraceStep[],
  investigationSummary: string,
  rawFindingsByStep: ReadonlyMap<number, string>,
  report: ReportUsage,
  abortSignal?: AbortSignal,
): AsyncGenerator<AgentStreamEvent, SynthesisOutcome> {
  const dossier = buildFullDossierContext(ctx, { wrapLeafPackets: false });
  const prompt = synthesisPrompt(dossier, traces, investigationSummary, rawFindingsByStep);
  try {
    const stream = startSynthesisStream(model, prompt, abortSignal);
    for await (const partial of stream.partialOutputStream) {
      if (abortSignal?.aborted) break;
      yield {
        type: "synthesis_partial",
        partial: AgentPartialSynthesisSchema.parse({ ...partial, engine: "vercel-ai-sdk" }),
      };
    }
    const baseUsage = await collectStreamUsage(stream.usage);
    if (baseUsage.promptTokens + baseUsage.completionTokens > 0) report(baseUsage);
    if (abortSignal?.aborted) {
      return {
        engine: "grounded-local",
        synth: buildLocalSynthesis(ctx.thesis, traces, ctx.secSnapshot),
      };
    }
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
    return {
      engine: "grounded-local",
      fallbackReason: synthesisFallbackReason(err),
      synth: buildLocalSynthesis(ctx.thesis, traces, ctx.secSnapshot),
    };
  }
}

async function executeToolStep(tool: ResearchTool, stepIndex: number, ctx: ResearchContext) {
  const started = performance.now();
  const out = await tool.execute(ctx, {});
  const trace: AgentTraceStep = {
    stepIndex,
    toolName: tool.name,
    label: tool.label,
    status: "done",
    durationMs: Math.max(1, Math.round(performance.now() - started)),
    finding: out.finding,
    citation: out.citation,
  };
  return { trace, proposal: out.proposal };
}

function finalizeBriefing(params: {
  ctx: AutonomousIcContext;
  traces: AgentTraceStep[];
  proposals: AgentProposal[];
  outcome: SynthesisOutcome;
}): AgentBriefing {
  const { ctx } = params;
  const dossier =
    params.outcome.dossier ?? buildFullDossierContext(ctx, { wrapLeafPackets: false });
  const sources = proposalSources(dossier, params.traces, params.outcome.rawFindingsByStep);
  const finalProposals = mergeGroundedProposals({
    llmDrafts: params.outcome.synth.customProposals,
    deterministic: params.proposals,
    sources,
  });
  const groundingReport = verifyBriefingGrounding({ synth: params.outcome.synth, sources });
  return AgentBriefingSchema.parse({
    ticker: ctx.thesis.ticker,
    engine: params.outcome.engine,
    ...(params.outcome.fallbackReason ? { fallbackReason: params.outcome.fallbackReason } : {}),
    verdict: params.outcome.synth.verdict,
    bullSynthesis: params.outcome.synth.bullSynthesis,
    bearCritique: params.outcome.synth.bearCritique,
    bearRebuttal: params.outcome.synth.bearRebuttal,
    accountingCheck: params.outcome.synth.accountingCheck,
    convictionScore: computeConvictionScore(ctx.thesis),
    traces: params.traces,
    proposals: finalProposals,
    groundingReport,
  });
}

async function* resolveSynthesisOutcome(
  model: LanguageModel | null,
  params: AutonomousIcContext & { onUsage?: ReportUsage },
  traces: AgentTraceStep[],
  abortSignal?: AbortSignal,
) {
  if (!model || abortSignal?.aborted) {
    return {
      engine: "grounded-local" as const,
      fallbackReason: undefined,
      synth: buildLocalSynthesis(params.thesis, traces, params.secSnapshot),
    };
  }
  const channel = createTraceChannel<AgentTraceStep>();
  const investigation = runAutonomousIcInvestigation(model, params, traces.length, {
    abortSignal,
    priorFindings: [...traces],
    onTrace: channel.push,
  });
  for await (const extraTrace of channel.drain(investigation)) {
    traces.push(extraTrace);
    yield { type: "trace_done" as const, trace: extraTrace };
  }
  const inv = await investigation;
  if (inv.usage.promptTokens + inv.usage.completionTokens > 0) params.onUsage?.(inv.usage);
  return yield* streamLlmSynthesis(
    model,
    params,
    traces,
    inv.investigationSummary,
    inv.rawFindingsByStep,
    (usage) =>
      params.onUsage?.({
        promptTokens: inv.usage.promptTokens + usage.promptTokens,
        completionTokens: inv.usage.completionTokens + usage.completionTokens,
      }),
    abortSignal,
  );
}

export async function* streamResearchAgent(
  params: AutonomousIcContext & {
    revisions?: readonly ThesisRevision[];
    marketQuote?: MarketQuoteSnapshot | null;
    priorRun?: SavedAgentRun | null;
    byok?: ByokCredentials;
    localOnly?: boolean;
    onUsage?: ReportUsage;
    abortSignal?: AbortSignal;
  },
): AsyncGenerator<AgentStreamEvent> {
  const traces: AgentTraceStep[] = [];
  const proposals: AgentProposal[] = [];
  for (const [idx, toolSpec] of PIPELINE_TOOL_SEQUENCE.entries()) {
    if (params.abortSignal?.aborted) return;
    const stepIndex = idx + 1;
    yield { type: "trace_start", stepIndex, toolName: toolSpec.name, label: toolSpec.label };
    const { trace, proposal } = await executeToolStep(toolSpec, stepIndex, params);
    traces.push(trace);
    if (proposal) proposals.push(proposal);
    yield { type: "trace_done", trace };
  }
  const outcome = yield* resolveSynthesisOutcome(
    params.localOnly
      ? null
      : resolveByokModel(params.byok, params.sourceText, JSON.stringify(params.thesis)),
    params,
    traces,
    params.abortSignal,
  );
  if (params.abortSignal?.aborted) return;
  yield {
    type: "briefing_ready",
    briefing: finalizeBriefing({
      ctx: params,
      traces,
      proposals,
      outcome,
    }),
  };
}

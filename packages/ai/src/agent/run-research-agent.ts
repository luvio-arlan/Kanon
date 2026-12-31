import {
  type AgentPriceEvidence,
  hasLocalOnlyMarker,
  type MarketQuoteSnapshot,
  priceResearchThesis,
  proposalWithOriginal,
  restrictedFinancials,
  type SavedAgentRun,
  type ThesisRevision,
} from "@kanon/core";
import type { LanguageModel } from "ai";
import { type ByokCredentials, resolveByokModel } from "../copilot/run-copilot";
import {
  type ReportUsage,
  type SynthesisOutcome,
  streamLlmSynthesis,
} from "./autonomous/stream-synthesis";
import { runAutonomousIcInvestigation } from "./autonomous-ic";
import {
  type AutonomousIcContext,
  buildFullDossierContext,
  buildLocalSynthesis,
  computeConvictionScore,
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
  priceEvidence: AgentPriceEvidence;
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
    localOnly: restrictedContext(ctx) ? true : undefined,
    priceBasis: params.priceEvidence.currentPrice,
    priceEvidence: params.priceEvidence,
    engine: params.outcome.engine,
    ...(params.outcome.fallbackReason ? { fallbackReason: params.outcome.fallbackReason } : {}),
    verdict: params.outcome.synth.verdict,
    bullSynthesis: params.outcome.synth.bullSynthesis,
    bearCritique: params.outcome.synth.bearCritique,
    bearRebuttal: params.outcome.synth.bearRebuttal,
    accountingCheck: params.outcome.synth.accountingCheck,
    convictionScore: computeConvictionScore(ctx.thesis),
    traces: params.traces,
    proposals: finalProposals.map((p) => proposalWithOriginal(p, ctx.thesis.businessFilter)),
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
  return yield* streamLlmSynthesis({
    model,
    ctx: params,
    traces,
    investigationSummary: inv.investigationSummary,
    rawFindingsByStep: inv.rawFindingsByStep,
    report: (usage) =>
      params.onUsage?.({
        promptTokens: inv.usage.promptTokens + usage.promptTokens,
        completionTokens: inv.usage.completionTokens + usage.completionTokens,
      }),
    abortSignal,
  });
}

type AgentInput = AutonomousIcContext & {
  revisions?: readonly ThesisRevision[];
  marketQuote?: MarketQuoteSnapshot | null;
  priorRun?: SavedAgentRun | null;
  byok?: ByokCredentials;
  localOnly?: boolean;
  onUsage?: ReportUsage;
  abortSignal?: AbortSignal;
};
type FurtherEvidence = Omit<AutonomousIcContext, "thesis" | "secSnapshot" | "sourceText"> &
  Pick<AgentInput, "marketQuote" | "revisions" | "priorRun">;
function restrictedContext(ctx: AutonomousIcContext) {
  return restrictedFinancials(ctx.secSnapshot) || hasLocalOnlyMarker([ctx.thesis, ctx.sourceText]);
}
function resolveResearchModel(params: AgentInput) {
  if (params.localOnly || params.abortSignal?.aborted || restrictedContext(params)) return null;
  return resolveByokModel(params.byok, params.sourceText, JSON.stringify(params.thesis));
}
export async function* streamResearchAgent(
  input: AgentInput,
  loadAfterFinancials?: () => Promise<FurtherEvidence>,
): AsyncGenerator<AgentStreamEvent> {
  let priced = priceResearchThesis(input.thesis, input.marketQuote);
  let params = { ...input, thesis: priced.thesis };
  const traces: AgentTraceStep[] = [];
  const proposals: AgentProposal[] = [];
  for (const [idx, toolSpec] of PIPELINE_TOOL_SEQUENCE.entries()) {
    if (params.abortSignal?.aborted) return;
    if (idx === 1 && loadAfterFinancials) {
      const evidence = await loadAfterFinancials();
      if (params.abortSignal?.aborted) return;
      priced = priceResearchThesis(input.thesis, evidence.marketQuote);
      params = { ...input, ...evidence, thesis: priced.thesis };
    }
    const stepIndex = idx + 1;
    yield { type: "trace_start", stepIndex, toolName: toolSpec.name, label: toolSpec.label };
    const { trace, proposal } = await executeToolStep(toolSpec, stepIndex, params);
    traces.push(trace);
    if (proposal) proposals.push(proposal);
    yield { type: "trace_done", trace };
  }
  const outcome = yield* resolveSynthesisOutcome(
    resolveResearchModel(params),
    params,
    traces,
    params.abortSignal,
  );
  if (params.abortSignal?.aborted) return;
  yield {
    type: "briefing_ready",
    briefing: finalizeBriefing({
      ctx: params,
      priceEvidence: priced.priceEvidence,
      traces,
      proposals,
      outcome,
    }),
  };
}

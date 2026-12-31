import { z } from "zod";
import { isExternalTool } from "../mcp/external-tools";
import {
  extractNormalizedNumbers,
  type GroundingVerificationReport,
  matchesFigure,
  periodsCompatible,
  splitAnswerIntoClaims,
  verifyGroundedClaims,
} from "../verification";
import type { AgentProposal, AgentTraceStep } from "./types";

const SafeLlmProposalTargetSchema = z.enum([
  "variant_perception",
  "key_debate",
  "pre_mortem",
  "exit_rule",
]);

export const LlmProposalDraftSchema = z.object({
  id: z.string().min(2).max(40),
  target: SafeLlmProposalTargetSchema,
  title: z.string().min(4).max(80),
  content: z.string().min(12).max(420),
  rationale: z.string().min(6).max(200),
  citation: z.string().min(2).max(120),
});

export type LlmProposalDraft = z.infer<typeof LlmProposalDraftSchema>;

export function isProposalGrounded(draft: LlmProposalDraft, evidenceCorpus: string): boolean {
  const figures = extractNormalizedNumbers(
    [draft.title, draft.content, draft.rationale].join("\n"),
  );
  if (!figures.length) return true;
  const evidence = extractNormalizedNumbers(evidenceCorpus, true);
  return figures.every((claim) =>
    evidence.some(
      (source) =>
        (!claim.concept || claim.concept === source.concept) &&
        matchesFigure(claim, source) &&
        periodsCompatible(claim.period, source.period),
    ),
  );
}

type ProposalSource = { citation: string; finding: string };

export function proposalSources(
  dossier: string,
  traces: readonly AgentTraceStep[],
  rawFindingsByStep?: ReadonlyMap<number, string>,
) {
  const sources = new Map<string, ProposalSource>();
  const thesis = { citation: "研究档案", finding: dossier };
  sources.set("D0", thesis);
  sources.set("Thesis dossier", thesis);
  for (const trace of traces) {
    if (isExternalTool(trace.toolName)) continue;
    const finding = rawFindingsByStep?.get(trace.stepIndex) ?? trace.finding;
    if (trace.status !== "done" || !finding.trim() || trace.finding === "[假设情景·非财报基数]")
      continue;
    sources.set(`T${trace.stepIndex}`, {
      citation: `步骤 ${trace.stepIndex} · ${trace.citation}`,
      finding,
    });
  }
  return sources;
}

export function verifyBriefingGrounding(params: {
  synth: {
    verdict: string;
    bullSynthesis: string;
    bearCritique: string;
    bearRebuttal?: string;
    accountingCheck: string;
  };
  sources: ReadonlyMap<string, ProposalSource>;
}): GroundingVerificationReport {
  const chunkMap = new Map<string, string>();
  for (const [key, src] of params.sources) {
    if (key === "Thesis dossier") continue;
    if (src.finding.trim()) chunkMap.set(key, src.finding);
  }
  const allIds = [...chunkMap.keys()];
  const text = [
    params.synth.verdict,
    params.synth.bullSynthesis,
    params.synth.bearCritique,
    params.synth.bearRebuttal ?? "",
    params.synth.accountingCheck,
  ]
    .filter(Boolean)
    .join("\n");
  const claims = splitAnswerIntoClaims(text, allIds, chunkMap).map((claim) => {
    const refs = [
      ...new Set(
        claim.text.match(/(?<![a-z0-9])(?:D0|T\d{1,4})(?![a-z0-9])/gi)?.map((s) => s.toUpperCase()),
      ),
    ];
    return refs.length ? { ...claim, citations: refs } : claim;
  });
  return verifyGroundedClaims({ claims, chunkMap });
}

function pickGroundedLlmProposals(
  llmDrafts: readonly LlmProposalDraft[],
  sources: ReadonlyMap<string, ProposalSource>,
): { accepted: AgentProposal[]; usedTargets: Set<string> } {
  const accepted: AgentProposal[] = [];
  const usedTargets = new Set<string>();
  for (const draft of llmDrafts) {
    if (usedTargets.has(draft.target)) continue;
    const source = sources.get(draft.citation.trim());
    if (!source || !isProposalGrounded(draft, source.finding)) continue;
    const cleanId = draft.id.replace(/[^a-z0-9_-]/gi, "").slice(0, 24) || String(accepted.length);
    if (accepted.some((p) => p.id === `llm-${cleanId}`)) continue;
    accepted.push({
      id: `llm-${cleanId}`,
      target: draft.target,
      title: draft.title,
      content: draft.content,
      rationale: draft.rationale,
      citation: source.citation,
    });
    usedTargets.add(draft.target);
    if (accepted.length >= 3) break;
  }
  return { accepted, usedTargets };
}

export function mergeGroundedProposals(params: {
  llmDrafts?: readonly LlmProposalDraft[];
  deterministic: readonly AgentProposal[];
  sources: ReadonlyMap<string, ProposalSource>;
}): AgentProposal[] {
  const { accepted, usedTargets } = pickGroundedLlmProposals(
    params.llmDrafts ?? [],
    params.sources,
  );
  const hypotheses = new Set<string>();
  for (const base of params.deterministic) {
    const id = base.meta?.hypothesisId;
    if (id && hypotheses.has(id)) continue;
    if (id) hypotheses.add(id);
    if (usedTargets.has(base.target) && base.target !== "hypothesis_update") continue;
    accepted.push(base);
    if (accepted.length >= 8) break;
  }
  return accepted.slice(0, 8);
}

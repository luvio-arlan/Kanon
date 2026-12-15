import { z } from "zod";
import { extractNormalizedNumbers, matchesFigure, periodsCompatible } from "../verification";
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
      (source) => matchesFigure(claim, source) && periodsCompatible(claim.period, source.period),
    ),
  );
}

type ProposalSource = { citation: string; finding: string };

export function proposalSources(dossier: string, traces: readonly AgentTraceStep[]) {
  const sources = new Map<string, ProposalSource>();
  const thesis = { citation: "研究档案", finding: dossier };
  sources.set("D0", thesis);
  sources.set("Thesis dossier", thesis);
  for (const trace of traces) {
    if (
      trace.status !== "done" ||
      !trace.finding.trim() ||
      trace.finding === "[假设情景·非财报基数]"
    )
      continue;
    sources.set(`T${trace.stepIndex}`, {
      citation: `步骤 ${trace.stepIndex} · ${trace.citation}`,
      finding: trace.finding,
    });
  }
  return sources;
}

function pickGroundedLlmProposals(
  llmDrafts: readonly LlmProposalDraft[],
  sources: ReadonlyMap<string, ProposalSource>,
): { accepted: AgentProposal[]; usedTargets: Set<string> } {
  const accepted: AgentProposal[] = [];
  const usedTargets = new Set<string>();
  for (const draft of llmDrafts) {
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

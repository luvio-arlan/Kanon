import { z } from "zod";
import { extractNormalizedNumbers, matchesFigure, periodsCompatible } from "../verification";
import type { AgentProposal } from "./types";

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

function pickGroundedLlmProposals(
  llmDrafts: readonly LlmProposalDraft[],
  evidenceCorpus: string,
): { accepted: AgentProposal[]; usedTargets: Set<string> } {
  const accepted: AgentProposal[] = [];
  const usedTargets = new Set<string>();
  for (const draft of llmDrafts) {
    if (!isProposalGrounded(draft, evidenceCorpus)) continue;
    const cleanId = draft.id.replace(/[^a-z0-9_-]/gi, "").slice(0, 24) || String(accepted.length);
    accepted.push({
      id: `llm-${cleanId}`,
      target: draft.target,
      title: draft.title,
      content: draft.content,
      rationale: draft.rationale,
      citation: draft.citation,
    });
    usedTargets.add(draft.target);
    if (accepted.length >= 3) break;
  }
  return { accepted, usedTargets };
}

export function mergeGroundedProposals(params: {
  llmDrafts?: readonly LlmProposalDraft[];
  deterministic: readonly AgentProposal[];
  evidenceCorpus: string;
}): AgentProposal[] {
  const { accepted, usedTargets } = pickGroundedLlmProposals(
    params.llmDrafts ?? [],
    params.evidenceCorpus,
  );
  for (const base of params.deterministic) {
    if (usedTargets.has(base.target) && base.target !== "hypothesis_update") continue;
    accepted.push(base);
    if (accepted.length >= 8) break;
  }
  return accepted.slice(0, 8);
}

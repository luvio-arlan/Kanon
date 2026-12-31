import {
  type AgentProposal,
  proposalFilterKey,
  proposalTextChanged,
} from "../../../contracts/ai-contracts";
import type { ThesisDetail } from "../../../schemas/research";
export class StaleFieldProposalError extends Error {}

export function collectFilterKeyPatches(
  thesis: ThesisDetail,
  proposals: readonly AgentProposal[],
): Array<["variantPerception" | "keyDebate" | "preMortem", string]> {
  const map = new Map<"variantPerception" | "keyDebate" | "preMortem", string>();
  for (const prop of proposals) {
    const key = proposalFilterKey(prop.target);
    if (!key) continue;
    if (map.has(key) || proposalTextChanged(prop, thesis.businessFilter))
      throw new StaleFieldProposalError();
    map.set(key, prop.content);
  }
  return [...map.entries()];
}

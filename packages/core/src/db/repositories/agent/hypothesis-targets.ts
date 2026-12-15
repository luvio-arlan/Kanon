import { isDeepStrictEqual } from "node:util";
import type { AgentProposal } from "../../../contracts/ai-contracts";
import type { ThesisDetail } from "../../../schemas/research";

export class StaleHypothesisProposalError extends Error {}

export function validateHypothesisTargets(thesis: ThesisDetail, pending: readonly AgentProposal[]) {
  const seen = new Set<string>();
  for (const prop of pending) {
    if (prop.target !== "hypothesis_update") continue;
    const target = thesis.hypotheses.find((h) => h.id === prop.meta?.hypothesisId);
    if (
      !target ||
      seen.has(target.id) ||
      target.status === "invalidated" ||
      !isDeepStrictEqual(prop.meta?.expectedHypothesis, target)
    )
      throw new StaleHypothesisProposalError();
    seen.add(target.id);
  }
}

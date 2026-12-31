import { z } from "zod";
import type { BusinessFilter } from "../../schemas/research";
import { HypothesisSchema } from "../../schemas/thesis";

export const AgentProposalTargetSchema = z.enum([
  "variant_perception",
  "key_debate",
  "pre_mortem",
  "exit_rule",
  "hypothesis_update",
  "cross_check_draft",
  "catalyst_draft",
]);
export type AgentProposalTarget = z.infer<typeof AgentProposalTargetSchema>;

export const AgentProposalSchema = z.object({
  id: z.string().min(1),
  target: AgentProposalTargetSchema,
  title: z.string().min(4),
  beforePreview: z.string().optional(),
  content: z.string().min(8),
  rationale: z.string().min(6),
  citation: z.string().min(2),
  meta: z
    .object({
      hypothesisId: z.string().min(1).optional(),
      expectedHypothesis: HypothesisSchema.optional(),
      hypothesisIndex: z.number().int().min(0).max(4).optional(),
      hypothesisStatus: z.enum(["validated", "watching", "warning"]).optional(),
      peerCompany: z.string().optional(),
      peerRole: z.enum(["upstream", "downstream", "competitor", "primary"]).optional(),
      topic: z.string().optional(),
      catalystCategory: z
        .enum(["earnings", "product", "capital", "regulatory", "macro"])
        .optional(),
      catalystDateLabel: z.string().optional(),
      catalystMetric: z.string().optional(),
    })
    .optional(),
});
export type AgentProposal = z.infer<typeof AgentProposalSchema>;

export function proposalFilterKey(target: AgentProposalTarget) {
  if (target === "variant_perception") return "variantPerception";
  if (target === "pre_mortem") return "preMortem";
  if (target === "key_debate") return "keyDebate";
  return null;
}
export function proposalWithOriginal(p: AgentProposal, filter: BusinessFilter): AgentProposal {
  const key = proposalFilterKey(p.target);
  return key ? { ...p, beforePreview: filter[key] } : p;
}
export function proposalTextChanged(p: AgentProposal, filter: BusinessFilter) {
  const key = proposalFilterKey(p.target);
  return key !== null && filter[key] !== p.beforePreview;
}

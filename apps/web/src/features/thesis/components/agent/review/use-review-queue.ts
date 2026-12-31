"use client";

import { type AgentProposal, type BusinessFilter, proposalTextChanged } from "@kanon/core";
import { useState } from "react";
import type { StepId } from "../../step-rail";

export interface ProposalReviewProps {
  proposals: readonly AgentProposal[];
  appliedIds: readonly string[];
  businessFilter: BusinessFilter;
  canWrite: boolean;
  onApply: (proposalIds: readonly string[]) => Promise<boolean>;
  onSelectStep: (step: StepId) => void;
}

function toggleIn(set: readonly string[], id: string) {
  return set.includes(id) ? set.filter((item) => item !== id) : [...set, id];
}
function useBatch() {
  const [batch, setBatch] = useState(false);
  const [excluded, setExcluded] = useState<readonly string[]>([]);
  const toggle = (id: string) => setExcluded((prev) => toggleIn(prev, id));
  const close = () => {
    setBatch(false);
    setExcluded([]);
  };
  return { batch, excluded, toggle, start: () => setBatch(true), close };
}

export function useReviewQueue(p: ProposalReviewProps) {
  const [skipped, setSkipped] = useState<readonly string[]>([]);
  const [openId, setOpenId] = useState<string | null>(null);
  const [applying, setApplying] = useState(false);
  const group = useBatch();
  const state = (item: AgentProposal) => {
    if (p.appliedIds.includes(item.id)) return "applied";
    if (proposalTextChanged(item, p.businessFilter)) return "changed";
    return skipped.includes(item.id) ? "skipped" : "pending";
  };
  const pending = p.proposals.filter((item) => state(item) === "pending");
  const selected = pending
    .filter((item) => !group.excluded.includes(item.id))
    .map((item) => item.id);
  const active = p.proposals.find((item) => item.id === openId) ?? pending[0] ?? p.proposals[0];
  const apply = async (ids: readonly string[]) => {
    if (!p.canWrite || applying || !ids.length) return;
    setApplying(true);
    try {
      if (await p.onApply(ids)) {
        setOpenId(null);
        group.close();
      }
    } finally {
      setApplying(false);
    }
  };
  const defer = (id: string) => {
    setSkipped((prev) => toggleIn(prev, id));
    setOpenId(skipped.includes(id) ? id : null);
  };
  return { group, applying, apply, defer, state, pending, active, selected, setOpenId };
}
export type ReviewQueue = ReturnType<typeof useReviewQueue>;

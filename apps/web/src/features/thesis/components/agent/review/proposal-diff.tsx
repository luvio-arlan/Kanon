"use client";

import { type AgentProposal, getResearchStepMeta, proposalFilterKey } from "@kanon/core";
import { Button, Kbd } from "@kanon/ui";
import { IconArrowRight } from "@tabler/icons-react";
import type { StepId } from "../../step-rail";
import type { ReviewQueue } from "./use-review-queue";

export const TARGET_META: Record<AgentProposal["target"], { label: string; step: StepId }> = {
  variant_perception: { label: "预期差", step: 1 },
  key_debate: { label: "核心分歧", step: 1 },
  pre_mortem: { label: "逆向推演", step: 1 },
  hypothesis_update: { label: "核心假设", step: 2 },
  catalyst_draft: { label: "催化剂", step: 2 },
  cross_check_draft: { label: "产业链互证", step: 3 },
  exit_rule: { label: "离场条件", step: 5 },
};

function changeLabel(p: AgentProposal) {
  if (p.target === "exit_rule") return "放入纪律草稿，签署后生效";
  if (p.target === "hypothesis_update") return "更新假设记录";
  if (proposalFilterKey(p.target)) return p.beforePreview ? "替换原文" : "补充空白字段";
  return "新增记录";
}

export function ProposalDiff({
  proposal: p,
  changed,
}: {
  proposal: AgentProposal;
  changed: boolean;
}) {
  return (
    <div className="mt-2 space-y-2.5 text-sm leading-relaxed [overflow-wrap:anywhere]">
      {changed ? (
        <p className="text-xs leading-relaxed text-status-warn" role="status">
          当前内容与审计底稿不一致，或旧记录缺少原文。请重新审计后再采纳。
        </p>
      ) : null}
      {p.beforePreview ? (
        <div className="border-l-2 border-strong pl-2.5 text-ink-secondary">
          <p className="mb-1 text-xs text-ink-muted">审计时的记录</p>
          <p className="whitespace-pre-wrap">{p.beforePreview}</p>
        </div>
      ) : null}
      <div className="border-l-2 border-status-pass pl-2.5 text-ink-primary">
        <p className="mb-1 text-xs font-medium text-status-pass">{changeLabel(p)}</p>
        <p className="whitespace-pre-wrap">{p.content}</p>
      </div>
      <div className="space-y-1 text-xs leading-relaxed text-ink-secondary">
        <p>
          <span className="mr-2 font-medium text-ink-muted">修订依据</span>
          {p.rationale}
        </p>
        <p className="text-ink-muted">{p.citation}</p>
      </div>
    </div>
  );
}

function ApplyAction({ proposal, queue: q }: { proposal: AgentProposal; queue: ReviewQueue }) {
  if (q.state(proposal) === "skipped")
    return (
      <Button
        variant="outline"
        size="xs"
        disabled={q.applying}
        onClick={() => q.defer(proposal.id)}
      >
        恢复待审
      </Button>
    );
  if (q.state(proposal) !== "pending") return null;
  return (
    <>
      <Button
        variant="primary"
        size="xs"
        loading={q.applying}
        onClick={() => void q.apply([proposal.id])}
      >
        <span>{proposal.target === "exit_rule" ? "放入草稿" : "采纳"}</span>
        <Kbd className="border-ink-inverse/20 bg-transparent text-ink-inverse/80">⌘↵</Kbd>
      </Button>
      <Button variant="ghost" size="xs" disabled={q.applying} onClick={() => q.defer(proposal.id)}>
        <span>跳过</span>
        <Kbd>⌘⌫</Kbd>
      </Button>
    </>
  );
}

export function ProposalActions(p: {
  proposal: AgentProposal;
  queue: ReviewQueue;
  onSelectStep: (step: StepId) => void;
  canWrite: boolean;
}) {
  const { step } = TARGET_META[p.proposal.target];
  return (
    <div className="mt-3 flex flex-wrap items-center gap-1.5">
      {p.canWrite ? <ApplyAction proposal={p.proposal} queue={p.queue} /> : null}
      <Button variant="ghost" size="xs" className="ml-auto" onClick={() => p.onSelectStep(step)}>
        <span>看 {getResearchStepMeta(step).short}</span>
        <IconArrowRight size={13} stroke={1.5} />
      </Button>
    </div>
  );
}

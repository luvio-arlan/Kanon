"use client";

import { type AgentProposal, getResearchStepMeta } from "@kanon/core";
import { Button, cn, Kbd } from "@kanon/ui";
import { IconArrowRight, IconCheck, IconChecks } from "@tabler/icons-react";
import { type KeyboardEvent, useState } from "react";
import type { StepId } from "../../step-rail";

const TARGET_META: Record<AgentProposal["target"], { label: string; step: StepId }> = {
  variant_perception: { label: "预期差", step: 1 },
  key_debate: { label: "核心分歧", step: 1 },
  pre_mortem: { label: "逆向推演", step: 1 },
  hypothesis_update: { label: "核心假设", step: 2 },
  catalyst_draft: { label: "催化剂", step: 2 },
  cross_check_draft: { label: "产业链互证", step: 3 },
  exit_rule: { label: "离场条件", step: 5 },
};

interface ProposalReviewProps {
  proposals: readonly AgentProposal[];
  appliedIds: readonly string[];
  canWrite: boolean;
  onApply: (proposalIds: readonly string[]) => Promise<void>;
  onSelectStep: (step: StepId) => void;
}

function useReviewQueue(p: ProposalReviewProps) {
  const [skipped, setSkipped] = useState<readonly string[]>([]);
  const [openId, setOpenId] = useState<string | null>(null);
  const [applying, setApplying] = useState<readonly string[]>([]);
  const pending = p.proposals.filter(
    (item) => !p.appliedIds.includes(item.id) && !skipped.includes(item.id),
  );
  const active = p.proposals.find((item) => item.id === openId) ?? pending[0] ?? null;
  const apply = async (ids: readonly string[]) => {
    if (applying.length > 0 || ids.length === 0) return;
    setApplying(ids);
    try {
      await p.onApply(ids);
      setOpenId(null);
    } finally {
      setApplying([]);
    }
  };
  const skip = (id: string) => {
    setSkipped((prev) => [...prev, id]);
    setOpenId(null);
  };
  return { skipped, pending, active, applying, setOpenId, apply, skip };
}

function ProposalDiff({ proposal }: { proposal: AgentProposal }) {
  return (
    <div className="mt-2 space-y-1.5 text-sm leading-relaxed">
      {proposal.beforePreview ? (
        <p className="rounded-item bg-status-fail-soft px-2.5 py-1.5 text-ink-secondary line-through decoration-status-fail/50">
          <span className="sr-only">原文：</span>
          {proposal.beforePreview}
        </p>
      ) : null}
      <p className="rounded-item bg-status-pass-soft px-2.5 py-1.5 text-ink-primary">
        <span className="sr-only">改为：</span>
        {proposal.content}
      </p>
    </div>
  );
}

function ProposalActions(p: {
  applying: boolean;
  step: StepId;
  onApply: () => void;
  onSkip: () => void;
  onJump: () => void;
}) {
  return (
    <div className="mt-3 flex flex-wrap items-center gap-1.5">
      <Button variant="primary" size="xs" loading={p.applying} onClick={p.onApply}>
        <span>采纳</span>
        <Kbd className="border-ink-inverse/20 bg-transparent text-ink-inverse/80">⌘↵</Kbd>
      </Button>
      <Button variant="ghost" size="xs" disabled={p.applying} onClick={p.onSkip}>
        <span>跳过</span>
        <Kbd>⌘⌫</Kbd>
      </Button>
      <Button variant="ghost" size="xs" className="ml-auto" onClick={p.onJump}>
        <span>看 {getResearchStepMeta(p.step).short}</span>
        <IconArrowRight size={13} stroke={1.5} />
      </Button>
    </div>
  );
}

function ProposalStatus({ applied, skipped }: { applied: boolean; skipped: boolean }) {
  if (applied) {
    return (
      <span className="inline-flex items-center gap-1 text-xs text-status-pass">
        <IconCheck size={13} stroke={1.5} />
        已采纳
      </span>
    );
  }
  return skipped ? <span className="text-xs text-ink-muted">已跳过</span> : null;
}

function reviewShortcut(event: KeyboardEvent, onApply: () => void, onSkip: () => void) {
  if (!(event.metaKey || event.ctrlKey)) return;
  if (event.key !== "Enter" && event.key !== "Backspace") return;
  event.preventDefault();
  event.stopPropagation();
  if (event.key === "Enter") onApply();
  else onSkip();
}

function ProposalRow(p: {
  proposal: AgentProposal;
  queue: ReturnType<typeof useReviewQueue>;
  applied: boolean;
  canWrite: boolean;
  onSelectStep: (step: StepId) => void;
}) {
  const { proposal, queue } = p;
  const meta = TARGET_META[proposal.target];
  const open = proposal.id === queue.active?.id;
  return (
    <li className="py-3">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => queue.setOpenId(proposal.id)}
        className={cn(
          "flex w-full cursor-pointer items-baseline gap-2.5 text-left text-sm focus-visible:outline-none focus-visible:ring-[1.5px] focus-visible:ring-accent-coral/70",
          open ? "text-ink-primary" : "text-ink-secondary hover:text-ink-primary",
        )}
      >
        <span className="shrink-0 text-xs text-ink-muted">{meta.label}</span>
        <span className="min-w-0 flex-1 font-medium">{proposal.title}</span>
        <ProposalStatus applied={p.applied} skipped={queue.skipped.includes(proposal.id)} />
      </button>
      {open ? <ProposalDiff proposal={proposal} /> : null}
      {open && p.canWrite && !p.applied ? (
        <ProposalActions
          applying={queue.applying.includes(proposal.id)}
          step={meta.step}
          onApply={() => void queue.apply([proposal.id])}
          onSkip={() => queue.skip(proposal.id)}
          onJump={() => p.onSelectStep(meta.step)}
        />
      ) : null}
    </li>
  );
}

function ReviewHeader(p: {
  pendingIds: readonly string[];
  canWrite: boolean;
  applying: boolean;
  onApplyAll: () => void;
}) {
  const count = p.pendingIds.length;
  return (
    <div className="flex min-h-8 items-center justify-between gap-2">
      <h3 className="text-sm font-semibold text-ink-primary">
        修订提案
        <span className="ml-2 font-figure text-xs font-normal text-ink-muted tabular-nums">
          {count > 0 ? `${count} 项待定` : "已处理完"}
        </span>
      </h3>
      {p.canWrite && count >= 2 ? (
        <Button variant="ghost" size="xs" loading={p.applying} onClick={p.onApplyAll}>
          <IconChecks size={13} stroke={1.5} />
          <span>全部采纳 ({count})</span>
        </Button>
      ) : null}
    </div>
  );
}

export function ProposalReview(p: ProposalReviewProps) {
  const queue = useReviewQueue(p);
  if (p.proposals.length === 0) return null;
  const activeId = queue.active?.id ?? null;
  const pendingIds = queue.pending.map((item) => item.id);
  const onKeyDown = (event: KeyboardEvent) => {
    if (!activeId || !p.canWrite || !pendingIds.includes(activeId)) return;
    reviewShortcut(
      event,
      () => void queue.apply([activeId]),
      () => queue.skip(activeId),
    );
  };
  return (
    <section aria-label="修订提案" onKeyDown={onKeyDown}>
      <ReviewHeader
        pendingIds={pendingIds}
        canWrite={p.canWrite}
        applying={queue.applying.length > 1}
        onApplyAll={() => void queue.apply(pendingIds)}
      />
      <ul className="mt-1.5 divide-y divide-hairline border-y border-hairline">
        {p.proposals.map((proposal) => (
          <ProposalRow
            key={proposal.id}
            proposal={proposal}
            queue={queue}
            applied={p.appliedIds.includes(proposal.id)}
            canWrite={p.canWrite}
            onSelectStep={p.onSelectStep}
          />
        ))}
      </ul>
    </section>
  );
}

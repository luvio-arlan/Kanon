"use client";

import type { AgentProposal } from "@kanon/core";
import { Button, cn } from "@kanon/ui";
import { IconCheck, IconChecks } from "@tabler/icons-react";
import type { KeyboardEvent } from "react";
import { ProposalActions, ProposalDiff, TARGET_META } from "./proposal-diff";
import { type ProposalReviewProps, type ReviewQueue, useReviewQueue } from "./use-review-queue";

function ProposalStatus({ item, q }: { item: AgentProposal; q: ReviewQueue }) {
  switch (q.state(item)) {
    case "applied":
      return (
        <span className="shrink-0 text-xs text-status-pass">
          {item.target === "exit_rule" ? "已转草稿" : "已采纳"}
        </span>
      );
    case "skipped":
      return <span className="shrink-0 text-xs text-ink-muted">已跳过</span>;
    case "changed":
      return <span className="shrink-0 text-xs text-status-warn">需复核</span>;
    default:
      return null;
  }
}
function ProposalTitle({ item, q }: { item: AgentProposal; q: ReviewQueue }) {
  const batch = q.group.batch;
  const included = q.selected.includes(item.id);
  return (
    <button
      type="button"
      aria-label={batch ? `纳入修订 ${item.title}` : undefined}
      aria-expanded={batch ? undefined : q.active?.id === item.id}
      aria-pressed={batch ? included : undefined}
      disabled={q.applying}
      onClick={() => (batch ? q.group.toggle(item.id) : q.setOpenId(item.id))}
      className={cn(
        "flex min-h-10 w-full cursor-pointer items-center gap-2.5 text-left text-sm focus-visible:outline-none focus-visible:ring-[1.5px] focus-visible:ring-accent-coral/70",
        q.active?.id === item.id || batch
          ? "text-ink-primary"
          : "text-ink-secondary hover:text-ink-primary",
      )}
    >
      {batch ? (
        <span
          className={cn(
            "inline-flex size-4 shrink-0 self-center items-center justify-center rounded-badge border",
            included ? "border-ink-primary bg-ink-primary text-ink-inverse" : "border-strong",
          )}
        >
          {included ? <IconCheck size={12} stroke={1.5} /> : null}
        </span>
      ) : null}
      <span className="shrink-0 text-xs text-ink-muted">{TARGET_META[item.target].label}</span>
      <span className="min-w-0 flex-1 font-medium">{item.title}</span>
      <ProposalStatus item={item} q={q} />
    </button>
  );
}
function ProposalRow({
  item,
  q,
  p,
}: {
  item: AgentProposal;
  q: ReviewQueue;
  p: ProposalReviewProps;
}) {
  const open = q.group.batch || q.active?.id === item.id;
  return (
    <li className="py-3">
      <ProposalTitle item={item} q={q} />
      {open ? <ProposalDiff proposal={item} changed={q.state(item) === "changed"} /> : null}
      {open && !q.group.batch ? (
        <ProposalActions
          proposal={item}
          queue={q}
          canWrite={p.canWrite}
          onSelectStep={p.onSelectStep}
        />
      ) : null}
    </li>
  );
}
function ReviewHeader({ q, canWrite }: { q: ReviewQueue; canWrite: boolean }) {
  const count = q.pending.length;
  return (
    <div className="flex min-h-8 items-center justify-between gap-2">
      <h3 className="text-sm font-semibold text-ink-primary">
        修订提案
        <span
          role="status"
          className="ml-2 font-figure text-xs font-normal text-ink-muted tabular-nums"
        >
          {q.group.batch ? `已选 ${q.selected.length} / ${count}` : `${count} 项待定`}
        </span>
      </h3>
      {q.group.batch ? (
        <Button size="xs" variant="ghost" disabled={q.applying} onClick={q.group.close}>
          取消批量核对
        </Button>
      ) : canWrite && count >= 2 ? (
        <Button size="xs" variant="ghost" disabled={q.applying} onClick={q.group.start}>
          <IconChecks size={13} stroke={1.5} />
          <span>批量核对</span>
        </Button>
      ) : null}
    </div>
  );
}

function reviewShortcut(event: KeyboardEvent, q: ReviewQueue) {
  if (event.repeat || event.nativeEvent.isComposing || q.applying) return;
  if (
    !(event.metaKey || event.ctrlKey) ||
    q.group.batch ||
    !q.active ||
    q.state(q.active) !== "pending"
  )
    return;
  if (event.key !== "Enter" && event.key !== "Backspace") return;
  event.preventDefault();
  event.stopPropagation();
  if (event.key === "Enter") void q.apply([q.active.id]);
  else q.defer(q.active.id);
}
export function ProposalReview(p: ProposalReviewProps) {
  const q = useReviewQueue(p);
  if (!p.proposals.length) return null;
  const items = q.group.batch ? q.pending : p.proposals;
  return (
    <section
      aria-label="修订提案"
      aria-busy={q.applying}
      onKeyDown={p.canWrite ? (e) => reviewShortcut(e, q) : undefined}
    >
      <ReviewHeader q={q} canWrite={p.canWrite} />
      {q.group.batch ? (
        <p className="my-2 text-xs leading-relaxed text-ink-secondary">
          点选标题调整范围，确认后将选中内容写入档案。离场条件只放入草稿。
        </p>
      ) : null}
      <ul className="mt-1.5 divide-y divide-hairline border-y border-hairline">
        {items.map((item) => (
          <ProposalRow key={item.id} item={item} q={q} p={p} />
        ))}
      </ul>
      {q.group.batch && p.canWrite ? (
        <div className="mt-3 flex justify-end">
          <Button
            size="sm"
            variant="primary"
            loading={q.applying}
            disabled={!q.selected.length}
            onClick={() => void q.apply(q.selected)}
          >
            确认采纳 {q.selected.length} 项
          </Button>
        </div>
      ) : null}
    </section>
  );
}

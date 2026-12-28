"use client";

import type { SavedAgentRun } from "@kanon/core";
import { cn, KANON_TRANSITION_FAST, Spinner } from "@kanon/ui";
import { IconCheck, IconTrash } from "@tabler/icons-react";
import { motion } from "framer-motion";

export function formatLocalStamp(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso.slice(5, 16).replace("T", " ");
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function DeleteConfirmPill({
  deleting,
  onConfirm,
  onCancel,
}: {
  deleting: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  return (
    <span className="inline-flex shrink-0 items-center gap-1 rounded-pill border border-status-fail/30 bg-status-fail-soft/60 px-1.5 py-0.5 text-xs">
      <button
        type="button"
        disabled={deleting}
        onClick={onConfirm}
        className="cursor-pointer rounded-pill px-2 py-0.5 font-medium text-status-fail transition-colors hover:bg-status-fail-soft disabled:opacity-50"
      >
        {deleting ? <Spinner size="xs" decorative className="text-status-fail" /> : "确认删除"}
      </button>
      <button
        type="button"
        disabled={deleting}
        onClick={onCancel}
        className="cursor-pointer rounded-pill px-1.5 py-0.5 text-ink-muted transition-colors hover:text-ink-primary disabled:opacity-50"
      >
        取消
      </button>
    </span>
  );
}

function RunRowAction({
  confirming,
  deleting,
  onAskDelete,
  onConfirmDelete,
  onCancelDelete,
}: {
  confirming: boolean;
  deleting: boolean;
  onAskDelete: () => void;
  onConfirmDelete: () => void;
  onCancelDelete: () => void;
}) {
  if (confirming) {
    return (
      <DeleteConfirmPill
        deleting={deleting}
        onConfirm={onConfirmDelete}
        onCancel={onCancelDelete}
      />
    );
  }
  return (
    <button
      type="button"
      aria-label="删除该条审计记录"
      onClick={onAskDelete}
      className="flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-control text-ink-muted opacity-65 transition-[background-color,color,opacity] duration-150 hover:bg-status-fail-soft/75 hover:text-status-fail group-hover:opacity-100 focus-visible:opacity-100"
    >
      <IconTrash size={14} stroke={1.5} />
    </button>
  );
}

function RunRowSummary(p: {
  run: SavedAgentRun;
  isLatest: boolean;
  active: boolean;
  onSelect: () => void;
}) {
  return (
    <button
      type="button"
      onClick={p.onSelect}
      className="flex min-w-0 flex-1 cursor-pointer items-start gap-2.5 text-left"
    >
      <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center">
        {p.active ? <IconCheck size={14} stroke={1.5} className="text-accent-coral" /> : null}
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex flex-wrap items-center gap-2">
          <span className="font-figure text-xs font-medium text-ink-primary tabular-nums">
            {formatLocalStamp(p.run.createdAt)}
          </span>
          {p.isLatest ? (
            <span className="rounded-badge bg-status-pass-soft px-1.5 py-0.5 text-xs font-medium text-status-pass">
              最新
            </span>
          ) : null}
          <span className="font-figure text-xs text-ink-muted tabular-nums">
            完整度 {p.run.briefing.convictionScore}%
          </span>
        </span>
        <span className="mt-0.5 block truncate text-xs text-ink-secondary">
          {p.run.briefing.verdict}
        </span>
      </span>
    </button>
  );
}

export function HistoryRunRow(p: {
  run: SavedAgentRun;
  isLatest: boolean;
  active: boolean;
  canDelete?: boolean;
  confirming: boolean;
  deleting: boolean;
  onSelect: () => void;
  onAskDelete: () => void;
  onConfirmDelete: () => void;
  onCancelDelete: () => void;
}) {
  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: -4 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, height: 0 }}
      transition={KANON_TRANSITION_FAST}
      className={cn(
        "group flex items-center gap-2 px-3 py-2.5 transition-colors duration-150 ease-[var(--ease-kanon)]",
        p.active ? "bg-muted/65" : "hover:bg-muted/35",
      )}
    >
      <RunRowSummary run={p.run} isLatest={p.isLatest} active={p.active} onSelect={p.onSelect} />
      {p.canDelete !== false ? (
        <RunRowAction
          confirming={p.confirming}
          deleting={p.deleting}
          onAskDelete={p.onAskDelete}
          onConfirmDelete={p.onConfirmDelete}
          onCancelDelete={p.onCancelDelete}
        />
      ) : null}
    </motion.div>
  );
}

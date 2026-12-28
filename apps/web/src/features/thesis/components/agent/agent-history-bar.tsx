"use client";

import type { SavedAgentRun } from "@kanon/core";
import { Button, cn, KANON_TRANSITION_FAST, Tooltip } from "@kanon/ui";
import { IconChevronDown, IconHistory, IconRefresh, IconTrash } from "@tabler/icons-react";
import { AnimatePresence, motion } from "framer-motion";
import { useState } from "react";
import { DeleteConfirmPill, formatLocalStamp, HistoryRunRow } from "./agent-history-row";

export interface AgentHistoryBarProps {
  runs: readonly SavedAgentRun[];
  activeRunId: string | null;
  canDelete?: boolean;
  onSelect: (runId: string) => void;
  onDelete: (runId: string) => Promise<boolean>;
  onRerun?: () => Promise<void>;
}

function HistoryTrigger(p: {
  createdAt: string;
  isLatest: boolean;
  count: number;
  open: boolean;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      aria-expanded={p.open}
      onClick={p.onToggle}
      className="inline-flex min-w-0 cursor-pointer items-center gap-2 rounded-item px-1.5 py-0.5 text-xs transition-colors duration-150 hover:bg-muted/60"
    >
      <IconHistory size={14} stroke={1.5} className="shrink-0 text-ink-muted" />
      <span className="font-figure font-medium text-ink-primary tabular-nums">
        {formatLocalStamp(p.createdAt)}
      </span>
      <span
        className={cn(
          "rounded-badge px-1.5 py-0.5 font-medium",
          p.isLatest
            ? "bg-status-pass-soft text-status-pass"
            : "bg-titanium-subtle text-ink-secondary",
        )}
      >
        {p.isLatest ? "最新" : "历史"}
      </span>
      <span className="font-figure text-ink-muted tabular-nums">{p.count} 条</span>
      <IconChevronDown
        size={14}
        stroke={1.5}
        className={cn(
          "text-ink-muted transition-transform duration-200 ease-[var(--ease-kanon)]",
          p.open && "rotate-180",
        )}
      />
    </button>
  );
}

function HistoryHeaderActions(p: {
  isLatest: boolean;
  canDelete: boolean;
  open: boolean;
  confirming: boolean;
  deleting: boolean;
  onJumpLatest: () => void;
  onAskDelete: () => void;
  onConfirmDelete: () => void;
  onCancelDelete: () => void;
  onRerun?: () => Promise<void>;
}) {
  return (
    <div className="flex items-center gap-1">
      {!p.isLatest ? (
        <button
          type="button"
          onClick={p.onJumpLatest}
          className="cursor-pointer rounded-pill border border-hairline bg-canvas px-2.5 py-1 text-xs font-medium text-ink-secondary transition-colors hover:border-strong hover:text-ink-primary"
        >
          回到最新
        </button>
      ) : null}
      {p.open || !p.canDelete ? null : p.confirming ? (
        <DeleteConfirmPill
          deleting={p.deleting}
          onConfirm={p.onConfirmDelete}
          onCancel={p.onCancelDelete}
        />
      ) : (
        <Tooltip content="删除当前审计记录">
          <button
            type="button"
            aria-label="删除当前审计记录"
            onClick={p.onAskDelete}
            className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-control text-ink-muted transition-colors duration-150 hover:bg-status-fail-soft/75 hover:text-status-fail"
          >
            <IconTrash size={14} stroke={1.5} />
          </button>
        </Tooltip>
      )}
      {p.onRerun && !p.confirming ? (
        <Button variant="ghost" size="xs" onClick={() => void p.onRerun?.()}>
          <IconRefresh size={13} stroke={1.5} />
          <span>重新审计</span>
        </Button>
      ) : null}
    </div>
  );
}

function HistoryDropdownList(p: {
  runs: readonly SavedAgentRun[];
  activeId: string;
  canDelete: boolean;
  confirmId: string | null;
  deletingId: string | null;
  onSelectRun: (runId: string) => void;
  onAskDelete: (runId: string) => void;
  onConfirmDelete: (runId: string) => void;
  onCancelDelete: () => void;
}) {
  return (
    <motion.div
      initial={{ height: 0, opacity: 0 }}
      animate={{ height: "auto", opacity: 1 }}
      exit={{ height: 0, opacity: 0 }}
      transition={KANON_TRANSITION_FAST}
      className="mt-2 overflow-hidden rounded-panel border border-hairline"
    >
      <div className="kanon-scroll-thin max-h-[260px] divide-y divide-hairline overflow-y-auto">
        <AnimatePresence initial={false}>
          {p.runs.map((run, idx) => (
            <HistoryRunRow
              key={run.id}
              run={run}
              isLatest={idx === 0}
              active={run.id === p.activeId}
              canDelete={p.canDelete}
              confirming={p.confirmId === run.id}
              deleting={p.deletingId === run.id}
              onSelect={() => p.onSelectRun(run.id)}
              onAskDelete={() => p.onAskDelete(run.id)}
              onConfirmDelete={() => p.onConfirmDelete(run.id)}
              onCancelDelete={p.onCancelDelete}
            />
          ))}
        </AnimatePresence>
      </div>
    </motion.div>
  );
}

function useHistoryBarActions(
  onSelect: (id: string) => void,
  onDelete: (id: string) => Promise<boolean>,
) {
  const [open, setOpen] = useState(false);
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const toggleOpen = () => {
    setConfirmId(null);
    setOpen((v) => !v);
  };
  const selectRun = (id: string) => {
    onSelect(id);
    setConfirmId(null);
    setOpen(false);
  };
  const executeDelete = async (targetId: string) => {
    setDeletingId(targetId);
    try {
      await onDelete(targetId);
    } finally {
      setDeletingId(null);
      setConfirmId(null);
    }
  };
  return { open, confirmId, deletingId, setConfirmId, toggleOpen, selectRun, executeDelete };
}

export function AgentHistoryBar(p: AgentHistoryBarProps) {
  const canDelete = p.canDelete ?? true;
  const s = useHistoryBarActions(p.onSelect, p.onDelete);
  const activeRun = p.runs.find((r) => r.id === p.activeRunId) ?? p.runs[0];
  if (!activeRun) return null;
  const latestRun = p.runs[0];
  const isLatest = latestRun?.id === activeRun.id;

  return (
    <div>
      <div className="-ml-1.5 flex flex-wrap items-center justify-between gap-2">
        <HistoryTrigger
          createdAt={activeRun.createdAt}
          isLatest={isLatest}
          count={p.runs.length}
          open={s.open}
          onToggle={s.toggleOpen}
        />
        <HistoryHeaderActions
          {...{ isLatest, canDelete, open: s.open }}
          confirming={!s.open && s.confirmId === activeRun.id}
          deleting={s.deletingId === activeRun.id}
          onJumpLatest={() => latestRun && p.onSelect(latestRun.id)}
          onAskDelete={() => s.setConfirmId(activeRun.id)}
          onConfirmDelete={() => void s.executeDelete(activeRun.id)}
          onCancelDelete={() => s.setConfirmId(null)}
          onRerun={p.onRerun}
        />
      </div>
      <AnimatePresence initial={false}>
        {s.open ? (
          <HistoryDropdownList
            {...{ runs: p.runs, activeId: activeRun.id, canDelete }}
            confirmId={s.confirmId}
            deletingId={s.deletingId}
            onSelectRun={s.selectRun}
            onAskDelete={s.setConfirmId}
            onConfirmDelete={(id) => void s.executeDelete(id)}
            onCancelDelete={() => s.setConfirmId(null)}
          />
        ) : null}
      </AnimatePresence>
    </div>
  );
}

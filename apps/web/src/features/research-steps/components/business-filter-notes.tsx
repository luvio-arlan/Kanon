"use client";

import type { ThesisStatus } from "@kanon/core";
import { Button, Card, Textarea } from "@kanon/ui";
import { IconArchive, IconRefresh } from "@tabler/icons-react";

export function ThesisStatement(p: { value: string; onChange: (next: string) => void }) {
  return (
    <div className="space-y-2">
      <label htmlFor="thesis-summary" className="text-xs font-medium text-ink-muted">
        核心投资论点
      </label>
      <Textarea
        id="thesis-summary"
        variant="editorial"
        rows={1}
        value={p.value}
        onChange={(e) => p.onChange(e.target.value)}
        placeholder="一句话写清：这家公司凭什么持续赚钱，现在为什么值得看？"
        className="min-h-0 text-lg font-medium leading-relaxed tracking-[-0.01em]"
      />
    </div>
  );
}

function ArchiveFooterAction(props: {
  status: ThesisStatus;
  saving: boolean;
  onToggleArchive: () => void;
}) {
  return (
    <div className="flex items-center justify-end border-t border-hairline px-6 py-3 @md:px-7">
      <Button
        variant="ghost"
        size="xs"
        disabled={props.saving}
        onClick={props.onToggleArchive}
        className={
          props.status === "archived_veto"
            ? "text-ink-secondary hover:text-ink-primary"
            : "text-ink-muted hover:text-status-fail"
        }
      >
        {props.status === "archived_veto" ? (
          <>
            <IconRefresh size={14} stroke={1.5} />
            <span>恢复至活跃跟踪</span>
          </>
        ) : (
          <>
            <IconArchive size={14} stroke={1.5} />
            <span>暂不纳入并归档</span>
          </>
        )}
      </Button>
    </div>
  );
}

export function BusinessFilterNotesCard(props: {
  status: ThesisStatus;
  notes: string;
  saving: boolean;
  onNotes: (next: string) => void;
  onToggleArchive: () => void;
}) {
  return (
    <Card className="overflow-hidden">
      <div className="p-6 transition-colors duration-200 ease-[var(--ease-kanon)] focus-within:bg-canvas/45 @md:p-7">
        <label
          htmlFor="filter-notes"
          className="mb-3 block text-sm font-semibold tracking-[-0.01em] text-ink-primary"
        >
          补充研判
        </label>
        <Textarea
          id="filter-notes"
          variant="editorial"
          value={props.notes}
          onChange={(e) => props.onNotes(e.target.value)}
          placeholder="产业链位置、壁垒的薄弱环节，还没想清楚的地方…"
        />
      </div>
      <ArchiveFooterAction
        status={props.status}
        saving={props.saving}
        onToggleArchive={props.onToggleArchive}
      />
    </Card>
  );
}

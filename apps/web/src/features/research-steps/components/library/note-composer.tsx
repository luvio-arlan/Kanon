"use client";

import {
  hasLocalOnlyMarker,
  INTAKE_LOCAL_ONLY_MARKER,
  type ResearchNote,
  type ResearchNoteKind,
} from "@kanon/core";
import { ActionMenu, Badge, Button, Input, Textarea, Tooltip } from "@kanon/ui";
import { IconChevronDown, IconTrash } from "@tabler/icons-react";
import { calendarQuarterLabel } from "@/shared/lib/input-values";

export const NOTE_KIND_LABELS: Record<ResearchNoteKind, string> = {
  earnings_call: "法说会",
  filing_note: "年季报附注",
  channel_check: "渠道调研",
  guidance_log: "指引兑现",
};

export interface NoteDraft {
  kind: ResearchNoteKind;
  periodLabel: string;
  title: string;
  content: string;
}

export const EMPTY_NOTE_DRAFT: NoteDraft = {
  kind: "earnings_call",
  periodLabel: calendarQuarterLabel(),
  title: "",
  content: "",
};

function NoteMetaRow({
  draft,
  onPatch,
}: {
  draft: NoteDraft;
  onPatch: (p: Partial<NoteDraft>) => void;
}) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <ActionMenu
        ariaLabel="资料类型"
        triggerClassName="inline-flex h-8 items-center gap-1.5 rounded-control border border-hairline bg-surface px-2.5 text-xs text-ink-primary hover:border-strong"
        trigger={
          <>
            <span>{NOTE_KIND_LABELS[draft.kind]}</span>
            <IconChevronDown
              size={12}
              stroke={1.5}
              className="kanon-chevron text-ink-muted transition-transform duration-150 ease-[var(--ease-kanon)]"
            />
          </>
        }
        items={(Object.keys(NOTE_KIND_LABELS) as ResearchNoteKind[]).map((k) => ({
          id: k,
          label: NOTE_KIND_LABELS[k],
          selected: draft.kind === k,
          onSelect: () => onPatch({ kind: k }),
        }))}
      />
      <Input
        value={draft.periodLabel}
        onChange={(e) => onPatch({ periodLabel: e.target.value })}
        aria-label="季度如 FY26 Q2"
        placeholder="季度如 FY26 Q2"
        className="h-8 w-28 font-mono text-xs"
      />
      <Input
        value={draft.title}
        onChange={(e) => onPatch({ title: e.target.value })}
        aria-label="标题（如：云业务毛利与 CapEx 指引）"
        placeholder="标题（如：云业务毛利与 CapEx 指引）"
        className="h-8 min-w-[200px] flex-1 text-xs"
      />
    </div>
  );
}

export function NewNoteComposer({
  draft,
  saving,
  onPatch,
  onSave,
  onCancel,
}: {
  draft: NoteDraft;
  saving: boolean;
  onPatch: (p: Partial<NoteDraft>) => void;
  onSave: () => Promise<void>;
  onCancel: () => void;
}) {
  return (
    <div className="space-y-3 border-b border-hairline bg-canvas/35 px-6 py-5 @md:px-7">
      <NoteMetaRow draft={draft} onPatch={onPatch} />
      <Textarea
        variant="editorial"
        value={draft.content}
        onChange={(e) => onPatch({ content: e.target.value })}
        aria-label="粘贴电话会问答、管理层原话或 10-K 附注摘录"
        placeholder="粘贴电话会问答、管理层原话或 10-K 附注摘录…"
        className="min-h-[92px]"
      />
      <div className="flex justify-end gap-2">
        <Button variant="ghost" size="xs" onClick={onCancel}>
          取消
        </Button>
        <Button
          variant="primary"
          size="xs"
          loading={saving}
          disabled={!draft.title.trim() || !draft.content.trim()}
          onClick={() => void onSave()}
        >
          归档保存
        </Button>
      </div>
    </div>
  );
}

interface NoteRowItemProps {
  note: ResearchNote;
  active: boolean;
  deleting: boolean;
  onSelect: () => void;
  onDelete: () => void;
}

export function NoteRowItem({ note, active, deleting, onSelect, onDelete }: NoteRowItemProps) {
  const restricted = hasLocalOnlyMarker(note);
  return (
    <div
      data-local-only={restricted ? "" : undefined}
      className={`group/note flex items-start justify-between gap-3 border-l-2 px-6 py-3.5 transition-colors duration-150 ease-[var(--ease-kanon)] hover:bg-canvas/55 @md:px-7 ${
        active ? "border-l-accent-coral bg-muted/45" : "border-l-transparent"
      }`}
    >
      <button type="button" onClick={onSelect} className="min-w-0 flex-1 cursor-pointer text-left">
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant={active ? "coral" : "titanium"}>{NOTE_KIND_LABELS[note.kind]}</Badge>
          {restricted ? <Badge variant="mono">仅本地</Badge> : null}
          <span className="font-figure text-xs text-ink-muted tabular-nums">
            {note.periodLabel}
          </span>
          <span className="truncate text-sm font-medium text-ink-primary">{note.title}</span>
        </div>
        {note.guidancePromised ? (
          <div className="mt-1 font-figure text-xs text-ink-secondary tabular-nums">
            {note.guidanceMetric || "指引"}：承诺 {note.guidancePromised} → 兑现{" "}
            {note.guidanceDelivered || "待验证"}
          </div>
        ) : null}
        {active ? null : (
          <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-ink-secondary">
            {note.content.replaceAll(INTAKE_LOCAL_ONLY_MARKER, "").trim()}
          </p>
        )}
      </button>
      <Tooltip content="移除">
        <button
          type="button"
          onClick={deleting ? undefined : onDelete}
          aria-disabled={deleting}
          aria-label={`移除纪要 ${note.title}`}
          className="shrink-0 cursor-pointer rounded-item p-1.5 text-ink-muted opacity-0 transition-[opacity,background-color,color] duration-150 ease-[var(--ease-kanon)] hover:bg-status-fail-soft hover:text-status-fail focus-visible:opacity-100 group-focus-within/note:opacity-100 group-hover/note:opacity-100 [@media(hover:none)]:opacity-100 aria-disabled:cursor-not-allowed aria-disabled:opacity-40"
        >
          <IconTrash size={13} stroke={1.5} />
        </button>
      </Tooltip>
    </div>
  );
}

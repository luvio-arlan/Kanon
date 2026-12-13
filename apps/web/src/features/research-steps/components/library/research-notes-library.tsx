"use client";

import type { ResearchNote } from "@kanon/core";
import { AgentThinking, Button, Card, cn, Textarea } from "@kanon/ui";
import { IconPlus, IconScissors, IconSparkles } from "@tabler/icons-react";
import { useRef, useState } from "react";
import { apiCreateResearchNote, apiDeleteResearchNote } from "../../lib/notes-api";
import { GuidanceLedgerList } from "./guidance-ledger-list";
import { EMPTY_NOTE_DRAFT, NewNoteComposer, type NoteDraft, NoteRowItem } from "./note-composer";

function LibraryTabSwitch(p: {
  tab: "notes" | "guidance";
  onTab: (t: "notes" | "guidance") => void;
}) {
  return (
    <div className="inline-flex rounded-pill border border-hairline bg-surface p-0.5 text-xs">
      {(["notes", "guidance"] as const).map((t) => (
        <button
          key={t}
          type="button"
          onClick={() => p.onTab(t)}
          className={cn(
            "cursor-pointer rounded-pill px-2.5 py-0.5 transition-colors",
            p.tab === t ? "bg-titanium font-medium text-ink-primary" : "text-ink-muted",
          )}
        >
          {t === "notes" ? "纪要" : "指引"}
        </button>
      ))}
    </div>
  );
}

function LibraryHeader(p: {
  count: number;
  tab: "notes" | "guidance";
  composerOpen: boolean;
  digestLoading: boolean;
  onTab: (t: "notes" | "guidance") => void;
  onToggleComposer: () => void;
  onOpenClipper: () => void;
  onRunDigest: () => void;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-hairline px-6 py-4 sm:px-7">
      <div className="flex items-center gap-3">
        <div className="flex items-center gap-2">
          <h3 className="text-[15px] font-semibold tracking-[-0.015em] text-ink-primary">
            一手资料与法说会纪要库
          </h3>
          <span className="font-mono text-xs text-ink-muted tabular-nums">{p.count} 篇</span>
        </div>
        <LibraryTabSwitch tab={p.tab} onTab={p.onTab} />
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="outline" size="xs" onClick={p.onToggleComposer}>
          <IconPlus size={13} stroke={1.5} />
          <span>{p.composerOpen ? "收起" : "归档纪要"}</span>
        </Button>
        <Button variant="outline" size="xs" onClick={p.onOpenClipper}>
          <IconScissors size={14} stroke={1.5} />
          <span>原文摘录</span>
        </Button>
        <Button variant="titanium" size="xs" loading={p.digestLoading} onClick={p.onRunDigest}>
          {!p.digestLoading ? <IconSparkles size={14} stroke={1.5} /> : null}
          <span>{p.digestLoading ? "提炼中" : "AI 提炼"}</span>
        </Button>
      </div>
    </div>
  );
}

function NotesExpandToggle(p: { total: number; showAll: boolean; onToggle: () => void }) {
  if (p.total <= 6) return null;
  return (
    <div className="px-6 py-2.5 text-center sm:px-7">
      <button
        type="button"
        onClick={p.onToggle}
        className="cursor-pointer text-xs font-medium text-ink-secondary hover:text-ink-primary"
      >
        {p.showAll ? "收起较早纪要" : `展开全部 ${p.total} 篇纪要`}
      </button>
    </div>
  );
}

function NotesListSection(p: {
  notes: readonly ResearchNote[];
  selectedId: string | null;
  deletingIds: readonly string[];
  showAll: boolean;
  activeText: string;
  digestLoading: boolean;
  onToggleShowAll: () => void;
  onSelect: (note: ResearchNote) => void;
  onDelete: (id: string) => void;
  onText: (t: string) => void;
}) {
  const visible = p.showAll ? p.notes : p.notes.slice(0, 6);
  return (
    <>
      {p.notes.length > 0 ? (
        <div className="divide-y divide-hairline border-b border-hairline">
          {visible.map((note) => (
            <NoteRowItem
              key={note.id}
              note={note}
              active={p.selectedId === note.id}
              deleting={p.deletingIds.includes(note.id)}
              onSelect={() => p.onSelect(note)}
              onDelete={() => p.onDelete(note.id)}
            />
          ))}
          <NotesExpandToggle
            total={p.notes.length}
            showAll={p.showAll}
            onToggle={p.onToggleShowAll}
          />
        </div>
      ) : null}
      <div className="space-y-3 px-6 py-4 transition-colors focus-within:bg-canvas/45 sm:px-7">
        {p.digestLoading ? <AgentThinking variant="wave" label="正在提炼核心要点" /> : null}
        <Textarea
          variant="editorial"
          value={p.activeText}
          onChange={(e) => p.onText(e.target.value)}
          placeholder="点击上方已归档纪要或直接粘贴季度电话会原文进行 AI 提炼与划词摘录…"
          className="min-h-[84px]"
        />
      </div>
    </>
  );
}

interface ResearchNotesLibraryProps {
  thesisId: string;
  notes: readonly ResearchNote[];
  activeText: string;
  digestLoading: boolean;
  onNotesChange: (next: ResearchNote[]) => void;
  onActiveTextChange: (text: string) => void;
  onRunDigest: (text?: string) => Promise<void>;
  onOpenClipper: () => void;
}

function useNotesLibraryState(props: ResearchNotesLibraryProps, close: () => void) {
  const [draft, setDraft] = useState<NoteDraft>(EMPTY_NOTE_DRAFT);
  const [saving, setSaving] = useState(false);
  const [deletingIds, setDeletingIds] = useState<string[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(props.notes[0]?.id ?? null);
  const latest = useRef({ props, selectedId });
  latest.current = { props, selectedId };

  const handleCreate = async () => {
    setSaving(true);
    const created = await apiCreateResearchNote(props.thesisId, draft).finally(() =>
      setSaving(false),
    );
    if (!created) return;
    props.onNotesChange([created, ...latest.current.props.notes]);
    setSelectedId(created.id);
    props.onActiveTextChange(created.content);
    setDraft(EMPTY_NOTE_DRAFT);
    close();
  };
  const handleDelete = async (noteId: string) => {
    if (deletingIds.includes(noteId)) return;
    setDeletingIds((prev) => [...prev, noteId]);
    try {
      if (!(await apiDeleteResearchNote(props.thesisId, noteId))) return;
      const { props: current, selectedId: active } = latest.current;
      const remaining = current.notes.filter((n) => n.id !== noteId);
      current.onNotesChange(remaining);
      if (active !== noteId) return;
      const original = current.notes.find((n) => n.id === noteId);
      setSelectedId(remaining[0]?.id ?? null);
      if (current.activeText === original?.content)
        current.onActiveTextChange(remaining[0]?.content ?? "");
    } finally {
      setDeletingIds((prev) => prev.filter((id) => id !== noteId));
    }
  };
  return {
    draft,
    setDraft,
    saving,
    deletingIds,
    selectedId,
    setSelectedId,
    handleCreate,
    handleDelete,
  };
}

export function ResearchNotesLibrary(props: ResearchNotesLibraryProps) {
  const [composerOpen, setComposerOpen] = useState(false);
  const [showAll, setShowAll] = useState(false);
  const s = useNotesLibraryState(props, () => setComposerOpen(false));
  const [tab, setTab] = useState<"notes" | "guidance">("notes");
  const selectedNote = props.notes.find((n) => n.id === s.selectedId) ?? props.notes[0] ?? null;
  return (
    <Card className="overflow-hidden">
      <LibraryHeader
        count={props.notes.length}
        tab={tab}
        composerOpen={composerOpen}
        digestLoading={props.digestLoading}
        onTab={setTab}
        onToggleComposer={() => setComposerOpen((v) => !v)}
        onOpenClipper={props.onOpenClipper}
        onRunDigest={() => void props.onRunDigest(props.activeText)}
      />
      {composerOpen ? (
        <NewNoteComposer
          draft={s.draft}
          saving={s.saving}
          onPatch={(p) => s.setDraft((prev) => ({ ...prev, ...p }))}
          onSave={s.handleCreate}
          onCancel={() => setComposerOpen(false)}
        />
      ) : null}
      {tab === "guidance" ? (
        <GuidanceLedgerList thesisId={props.thesisId} selectedNote={selectedNote} />
      ) : (
        <NotesListSection
          notes={props.notes}
          selectedId={s.selectedId}
          deletingIds={s.deletingIds}
          showAll={showAll}
          activeText={props.activeText}
          digestLoading={props.digestLoading}
          onToggleShowAll={() => setShowAll((v) => !v)}
          onSelect={(note) => {
            s.setSelectedId(note.id);
            props.onActiveTextChange(note.content);
          }}
          onDelete={(id) => void s.handleDelete(id)}
          onText={props.onActiveTextChange}
        />
      )}
    </Card>
  );
}

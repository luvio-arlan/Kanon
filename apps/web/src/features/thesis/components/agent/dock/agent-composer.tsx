"use client";

import { ASK_QUESTION_MAX_LENGTH } from "@kanon/core";
import { Button, Kbd } from "@kanon/ui";
import { IconArrowUp, IconPlayerStop } from "@tabler/icons-react";
import { type KeyboardEvent, useEffect, useId } from "react";
import type { AskIcThread } from "../../../hooks/use-ask-ic-thread";
import { MIN_QUESTION_LENGTH } from "../../../lib/ask-history";
import type { ComposerOption } from "../../../lib/composer-options";
import { AgentSources } from "./agent-sources";
import { ComposerMenu } from "./composer-menu";
import { useComposerMenu } from "./use-composer-menu";

interface AgentComposerProps {
  ask: AskIcThread;
  references: readonly ComposerOption[];
  onAudit?: () => void;
}

function ComposerSubmit({ ask, ready }: { ask: AskIcThread; ready: boolean }) {
  if (ask.asking) {
    return (
      <Button variant="outline" size="xs" onClick={ask.onCancel}>
        <IconPlayerStop size={13} stroke={1.5} />
        <span>停止</span>
      </Button>
    );
  }
  return (
    <Button type="submit" variant={ready ? "primary" : "titanium"} size="sm" disabled={!ready}>
      <span>质询</span>
      <IconArrowUp size={13} stroke={1.5} />
    </Button>
  );
}

type Menu = ReturnType<typeof useComposerMenu>;

function ComposerHints({ ask, menu }: { ask: AskIcThread; menu: Menu }) {
  const length = ask.draft.length;
  if (length > ASK_QUESTION_MAX_LENGTH * 0.8)
    return (
      <span className="font-figure text-xs text-ink-muted tabular-nums">
        {length}/{ASK_QUESTION_MAX_LENGTH}
      </span>
    );
  const toggle = (kind: "command" | "reference") => {
    if (menu.open && menu.trigger?.kind === kind) menu.closePicker();
    else menu.openPicker(kind);
  };
  const cls =
    "kanon-hit-area inline-flex min-h-8 cursor-pointer items-center gap-1 rounded-badge px-1.5 text-xs text-ink-secondary hover:bg-muted aria-expanded:bg-muted pointer-coarse:min-h-10";
  return (
    <div className="flex shrink-0 items-center gap-0.5">
      <button
        type="button"
        aria-label="打开质询命令"
        onMouseDown={(e) => e.preventDefault()}
        aria-expanded={menu.open && menu.trigger?.kind === "command"}
        onClick={() => toggle("command")}
        className={cls}
      >
        <Kbd>/</Kbd>命令
      </button>
      <button
        type="button"
        aria-label="引用档案内容"
        onMouseDown={(e) => e.preventDefault()}
        aria-expanded={menu.open && menu.trigger?.kind === "reference"}
        onClick={() => toggle("reference")}
        className={cls}
      >
        <Kbd>@</Kbd>引用
      </button>
    </div>
  );
}

function ComposerActions({ ask, menu, ready }: { ask: AskIcThread; menu: Menu; ready: boolean }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-1 px-2.5 pb-2.5">
      <div className="flex min-w-0 items-center gap-0.5">
        <ComposerHints ask={ask} menu={menu} />
        <AgentSources />
      </div>
      <ComposerSubmit ask={ask} ready={ready} />
    </div>
  );
}

function ComposerField(p: {
  ask: AskIcThread;
  menu: ReturnType<typeof useComposerMenu>;
  menuId: string;
  onSubmit: () => void;
}) {
  const { ask, menu, menuId } = p;
  const { inputRef } = menu;
  useEffect(() => {
    const input = inputRef.current;
    if (ask.focusToken <= 0 || !input) return;
    input.focus({ preventScroll: true });
    input.setSelectionRange(input.value.length, input.value.length);
  }, [ask.focusToken, inputRef]);
  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229) {
      event.stopPropagation();
      return;
    }
    if (menu.handleKey(event)) return;
    if (event.key !== "Enter" || event.shiftKey) return;
    event.preventDefault();
    p.onSubmit();
  };
  return (
    <textarea
      ref={inputRef}
      rows={1}
      aria-label="投委会质询问题"
      aria-expanded={menu.open}
      aria-controls={menu.open ? menuId : undefined}
      aria-activedescendant={menu.open ? `${menuId}-${menu.activeIndex}` : undefined}
      role="combobox"
      aria-autocomplete="list"
      maxLength={ASK_QUESTION_MAX_LENGTH}
      value={ask.draft}
      placeholder="追问证据、假设或估值"
      onChange={(event) => {
        ask.onDraftChange(event.target.value);
        menu.setCaret(event.target.selectionStart);
        menu.setActiveIndex(0);
      }}
      onSelect={(event) => menu.setCaret(event.currentTarget.selectionStart)}
      onKeyDown={onKeyDown}
      className="kanon-scroll-thin block max-h-40 min-h-14 w-full resize-none bg-transparent px-4.5 pb-1 pt-4 text-reading leading-relaxed text-ink-primary [field-sizing:content] placeholder:text-ink-muted focus-visible:outline-none"
    />
  );
}

function RestoreDraft({ restore }: { restore: () => void }) {
  return (
    <div className="flex items-center justify-between gap-2 border-b border-hairline px-3 py-1.5 text-xs text-ink-muted">
      <span>已保留之前的问题</span>
      <Button variant="ghost" size="xs" onClick={restore}>
        恢复草稿
      </Button>
    </div>
  );
}

export function AgentComposer({ ask, references, onAudit }: AgentComposerProps) {
  const menuId = useId();
  const menu = useComposerMenu({
    value: ask.draft,
    references,
    onChange: ask.onDraftChange,
    onStage: ask.onStage,
    canAudit: Boolean(onAudit),
    onAction: (action) => (action === "audit" ? onAudit?.() : ask.onReset()),
  });
  const ready = !menu.open && !ask.asking && ask.draft.trim().length >= MIN_QUESTION_LENGTH;
  const submit = () => {
    if (ready) void ask.onAsk(ask.draft);
  };
  return (
    <form
      className="relative"
      onBlur={(e) => {
        if (menu.open && !e.currentTarget.contains(e.relatedTarget)) menu.closePicker();
      }}
      onSubmit={(event) => {
        if (event.target !== event.currentTarget) return;
        event.preventDefault();
        submit();
      }}
    >
      {menu.open ? (
        <ComposerMenu
          id={menuId}
          title={menu.trigger?.kind === "command" ? "命令" : "引用档案内容"}
          options={menu.options}
          activeIndex={menu.activeIndex}
          onHover={menu.setActiveIndex}
          onPick={menu.pick}
        />
      ) : null}
      <div data-active={ask.asking} className="kanon-halo rounded-card shadow-pill-active">
        {ask.onRestore ? <RestoreDraft restore={ask.onRestore} /> : null}
        <ComposerField ask={ask} menu={menu} menuId={menuId} onSubmit={submit} />
        <ComposerActions ask={ask} menu={menu} ready={ready} />
      </div>
    </form>
  );
}

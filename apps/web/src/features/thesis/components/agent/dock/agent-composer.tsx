"use client";

import { ASK_QUESTION_MAX_LENGTH } from "@kanon/core";
import { Button, Kbd } from "@kanon/ui";
import { IconArrowUp, IconPlayerStop } from "@tabler/icons-react";
import { type KeyboardEvent, useEffect, useId, useRef } from "react";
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

function ComposerHints({ length }: { length: number }) {
  if (length > ASK_QUESTION_MAX_LENGTH * 0.8) {
    return (
      <span className="font-figure text-xs text-ink-muted tabular-nums">
        {length}/{ASK_QUESTION_MAX_LENGTH}
      </span>
    );
  }
  return (
    <span aria-hidden="true" className="inline-flex items-center gap-1.5 text-xs text-ink-muted">
      <Kbd>/</Kbd> 命令
      <Kbd className="ml-1.5">@</Kbd> 引用
    </span>
  );
}

function ComposerField(p: {
  ask: AskIcThread;
  menu: ReturnType<typeof useComposerMenu>;
  menuId: string;
  onSubmit: () => void;
}) {
  const { ask, menu, menuId } = p;
  const inputRef = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    if (ask.focusToken > 0) inputRef.current?.focus();
  }, [ask.focusToken]);
  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.nativeEvent.isComposing || menu.handleKey(event)) return;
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
      }}
      onSelect={(event) => menu.setCaret(event.currentTarget.selectionStart)}
      onKeyDown={onKeyDown}
      className="kanon-scroll-thin block max-h-40 min-h-14 w-full resize-none bg-transparent px-4.5 pb-1 pt-4 text-reading leading-relaxed text-ink-primary [field-sizing:content] placeholder:text-ink-muted focus-visible:outline-none"
    />
  );
}

export function AgentComposer({ ask, references, onAudit }: AgentComposerProps) {
  const menuId = useId();
  const menu = useComposerMenu({
    value: ask.draft,
    references,
    onChange: ask.onDraftChange,
    onAction: (action) => (action === "audit" ? onAudit?.() : ask.onReset()),
  });
  const ready = !ask.asking && ask.draft.trim().length >= MIN_QUESTION_LENGTH;
  const submit = () => {
    if (ready) void ask.onAsk(ask.draft);
  };
  return (
    <form
      className="relative"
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
        <ComposerField ask={ask} menu={menu} menuId={menuId} onSubmit={submit} />
        <div className="flex items-center justify-between gap-3 px-3 pb-3 pl-4.5">
          <div className="flex min-w-0 items-center gap-2">
            <ComposerHints length={ask.draft.length} />
            <AgentSources />
          </div>
          <ComposerSubmit ask={ask} ready={ready} />
        </div>
      </div>
    </form>
  );
}

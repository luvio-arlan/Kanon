"use client";

import { ASK_QUESTION_MAX_LENGTH } from "@kanon/core";

import { type KeyboardEvent, useLayoutEffect, useRef, useState } from "react";

import { toast } from "sonner";
import {
  applyComposerOption,
  type ComposerOption,
  type ComposerTrigger,
  detectComposerTrigger,
  filterComposerOptions,
} from "../../../lib/composer-options";

interface ComposerMenuParams {
  value: string;
  references: readonly ComposerOption[];
  onChange: (next: string) => void;
  onStage: (next: string) => void;
  canAudit: boolean;
  onAction: (action: "audit" | "reset") => void;
}

function useTrigger(value: string) {
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const pending = useRef<{ text: string; index: number } | null>(null);
  const [caret, setCaret] = useState(0);
  const [manual, setManual] = useState<{
    source: string;
    trigger: ComposerTrigger | null;
    end: number;
  } | null>(null);
  if (manual && manual.source !== value) setManual(null);
  const trigger = manual?.source === value ? manual.trigger : detectComposerTrigger(value, caret);
  const openPicker = (kind: ComposerTrigger["kind"]) => {
    const field = inputRef.current;
    const start = kind === "command" ? 0 : (field?.selectionStart ?? value.length);
    const end = field?.selectionEnd ?? value.length;
    setManual({ source: value, trigger: { kind, query: "", start }, end });
    field?.focus({ preventScroll: true });
  };
  const closePicker = () => setManual({ source: value, trigger: null, end: caret });
  const resume = (text: string, index: number) => {
    pending.current = { text, index };
    setCaret(index);
  };
  useLayoutEffect(() => {
    const field = inputRef.current;
    const cursor = pending.current;
    if (!cursor || !field) return;
    pending.current = null;
    if (cursor.text !== value) return;
    field.focus({ preventScroll: true });
    field.setSelectionRange(cursor.index, cursor.index);
  }, [value]);
  const end = manual?.trigger && manual.source === value ? manual.end : caret;
  return { inputRef, caret: end, trigger, openPicker, closePicker, setCaret, resume };
}

function applySelection(
  p: ComposerMenuParams,
  selection: ReturnType<typeof useTrigger>,
  option: ComposerOption,
) {
  const { trigger, caret } = selection;
  if (!trigger) return;
  const next = applyComposerOption(p.value, caret, trigger, option);
  if (next.length > ASK_QUESTION_MAX_LENGTH) {
    toast.error("引用后将超过问题长度限制，请先精简草稿");
    return;
  }
  const staged = trigger.kind === "command" && !/^[/、]/.test(p.value);
  if (option.action) {
    if (!staged) p.onChange("");
    p.onAction(option.action);
  } else if (staged) p.onStage(next);
  else {
    p.onChange(next);
    selection.resume(next, trigger.start + (option.insert?.length ?? 0));
  }
  selection.closePicker();
}
export function useComposerMenu(p: ComposerMenuParams) {
  const selection = useTrigger(p.value);
  const { inputRef, trigger, openPicker, closePicker, setCaret } = selection;
  const [activeIndex, setActiveIndex] = useState(0);
  const options = trigger
    ? filterComposerOptions(trigger, p.references).filter((o) => o.action !== "audit" || p.canAudit)
    : [];
  const open = Boolean(trigger && options.length);
  const index = Math.min(activeIndex, Math.max(0, options.length - 1));
  const pick = (option: ComposerOption) => {
    applySelection(p, selection, option);
    setActiveIndex(0);
  };
  const handleKey = menuKeys(options, index, setActiveIndex, pick, closePicker);
  return {
    open,
    trigger,
    options,
    activeIndex: index,
    setActiveIndex,
    inputRef,
    setCaret,
    pick,
    handleKey,
    openPicker: (kind: ComposerTrigger["kind"]) => {
      setActiveIndex(0);
      openPicker(kind);
    },
    closePicker,
  };
}

function menuKeys(
  options: ComposerOption[],
  index: number,
  setActiveIndex: (i: number) => void,
  pick: (o: ComposerOption) => void,
  closePicker: () => void,
) {
  const step = (delta: number) => setActiveIndex((index + delta + options.length) % options.length);
  const pickActive = () => {
    const active = options[index];
    if (active) pick(active);
  };
  const keyActions = new Map<string, () => void>([
    ["ArrowDown", () => step(1)],
    ["ArrowUp", () => step(-1)],
    ["Enter", pickActive],
    ["Tab", pickActive],
    ["Escape", closePicker],
  ]);
  const handleKey = (event: KeyboardEvent): boolean => {
    const action = options.length ? keyActions.get(event.key) : undefined;
    if (!action) return false;
    action();
    event.preventDefault();
    event.stopPropagation();
    return true;
  };
  return handleKey;
}

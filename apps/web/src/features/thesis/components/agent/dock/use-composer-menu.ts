"use client";

import { type KeyboardEvent, useState } from "react";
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
  onAction: (action: "audit" | "reset") => void;
}

export function useComposerMenu(p: ComposerMenuParams) {
  const [caret, setCaret] = useState(0);
  const [dismissedAt, setDismissedAt] = useState<string | null>(null);
  const [activeIndex, setActiveIndex] = useState(0);
  const trigger: ComposerTrigger | null =
    dismissedAt === p.value ? null : detectComposerTrigger(p.value, caret);
  const options = trigger ? filterComposerOptions(trigger, p.references) : [];
  const open = trigger !== null && options.length > 0;
  const index = Math.min(activeIndex, Math.max(0, options.length - 1));

  const pick = (option: ComposerOption) => {
    if (!trigger) return;
    p.onChange(applyComposerOption(p.value, caret, trigger, option));
    setActiveIndex(0);
    if (option.action) p.onAction(option.action);
  };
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
    ["Escape", () => setDismissedAt(p.value)],
  ]);
  const handleKey = (event: KeyboardEvent): boolean => {
    const action = open ? keyActions.get(event.key) : undefined;
    if (!action) return false;
    action();
    event.preventDefault();
    event.stopPropagation();
    return true;
  };
  return { open, trigger, options, activeIndex: index, setActiveIndex, setCaret, pick, handleKey };
}

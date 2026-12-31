"use client";
import { Command } from "cmdk";
import { motion } from "framer-motion";
import { cn } from "../../lib/cn";
import { KANON_TAB_TRANSITION } from "../../lib/motion";
import { Kbd } from "../primitives/kbd";

export interface CommandEmptyAction {
  label: string;
  onSelect: () => void;
}

export function commandFilter(value: string, search: string, keywords?: string[]): number {
  const haystack = [value, ...(keywords ?? [])].join(" ").toLowerCase();
  const query = search.trim().toLowerCase();
  if (!query) return 1;
  if (haystack.includes(query)) return haystack.startsWith(query) ? 1 : 0.8;
  const tokens = query.split(/\s+/);
  return tokens.every((token) => haystack.includes(token)) ? 0.5 : 0;
}

export function CommandEmptyState({ action }: { action?: CommandEmptyAction }) {
  return (
    <Command.Empty className="flex flex-col items-center gap-3 py-10 text-center text-sm text-ink-muted">
      <span>未找到匹配项</span>
      {action ? (
        <button
          type="button"
          onClick={action.onSelect}
          className="rounded-pill border border-hairline px-3 py-1.5 text-ink-primary hover:border-strong"
        >
          {action.label}
        </button>
      ) : null}
    </Command.Empty>
  );
}

export function ScopeSwitcher({
  scope,
  onScope,
}: {
  scope: "main" | "glossary";
  onScope: (next: "main" | "glossary") => void;
}) {
  const tabs: ReadonlyArray<{ id: "main" | "glossary"; label: string }> = [
    { id: "main", label: "指令" },
    { id: "glossary", label: "术语" },
  ];
  return (
    <div className="flex shrink-0 items-center gap-0.5 rounded-control border border-hairline bg-muted/75 p-0.5 shadow-input">
      {tabs.map((tab) => {
        const active = scope === tab.id;
        return (
          <button
            key={tab.id}
            type="button"
            onClick={() => onScope(tab.id)}
            className={cn(
              "relative h-7 cursor-pointer rounded-badge px-2.5 text-xs font-medium transition-colors duration-150 ease-[var(--ease-kanon)]",
              active ? "text-ink-primary" : "text-ink-muted hover:text-ink-primary",
            )}
          >
            {active ? (
              <motion.span
                layoutId="command-scope-pill"
                transition={KANON_TAB_TRANSITION}
                className="pointer-events-none absolute inset-0 rounded-badge border border-hairline bg-surface shadow-pill-active"
              />
            ) : null}
            <span className="relative z-10">{tab.label}</span>
          </button>
        );
      })}
    </div>
  );
}

export function CommandFooterBar({ onHelp }: { onHelp?: () => void }) {
  return (
    <div className="flex h-10 items-center justify-between border-t border-hairline bg-canvas/45 px-4 text-xs text-ink-muted">
      <span className="inline-flex items-center gap-1.5">
        <Kbd>↑</Kbd>
        <Kbd>↓</Kbd>
        <span>切换</span>
      </span>
      {onHelp ? (
        <button
          type="button"
          aria-label="键盘快捷键"
          onClick={onHelp}
          className="kanon-hit-area inline-flex min-h-7 cursor-pointer items-center gap-1.5 hover:text-ink-primary"
        >
          <Kbd>?</Kbd>
          <span>快捷键</span>
        </button>
      ) : null}
      <span className="inline-flex items-center gap-1.5">
        <Kbd>↵</Kbd>
        <span>执行</span>
      </span>
    </div>
  );
}

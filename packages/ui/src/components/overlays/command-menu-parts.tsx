import { Command } from "cmdk";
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

export function CommandFooterBar() {
  return (
    <div className="flex h-10 items-center justify-between border-t border-hairline bg-canvas/45 px-4 text-xs text-ink-muted">
      <span className="inline-flex items-center gap-1.5">
        <Kbd>↑</Kbd>
        <Kbd>↓</Kbd>
        <span>切换</span>
      </span>
      <span className="inline-flex items-center gap-1.5">
        <Kbd>↵</Kbd>
        <span>执行</span>
      </span>
    </div>
  );
}

"use client";

import type { AskTurn } from "@kanon/core";
import { IconMessages, IconRefresh } from "@tabler/icons-react";

interface AskThreadHistoryProps {
  turns: readonly AskTurn[];
  disabled: boolean;
  onReset: () => void;
}

export function AskThreadHistory({ turns, disabled, onReset }: AskThreadHistoryProps) {
  if (turns.length === 0) return null;
  return (
    <div className="space-y-2.5 border-b border-hairline px-5 py-3.5 sm:px-6">
      <div className="flex items-center justify-between gap-2">
        <span className="flex items-center gap-1.5 text-xs text-ink-muted">
          <IconMessages size={12} stroke={1.5} />
          <span>此前 {turns.length} 轮追问 · 仅用于理解指代</span>
        </span>
        <button
          type="button"
          disabled={disabled}
          onClick={onReset}
          className="inline-flex cursor-pointer items-center gap-1 rounded-item px-2 py-1 text-xs text-ink-secondary transition-colors duration-150 hover:bg-muted/80 hover:text-ink-primary disabled:pointer-events-none disabled:opacity-45"
        >
          <IconRefresh size={12} stroke={1.5} />
          <span>新话题</span>
        </button>
      </div>
      <ol className="space-y-2">
        {turns.map((turn) => (
          <li key={`${turn.question}·${turn.answer}`} className="space-y-0.5 text-xs leading-[1.6]">
            <p className="font-medium text-ink-primary">{turn.question}</p>
            <p className="line-clamp-2 text-ink-secondary">{turn.answer}</p>
          </li>
        ))}
      </ol>
    </div>
  );
}

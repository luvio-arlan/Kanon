"use client";

import { IconMessageQuestion } from "@tabler/icons-react";
import { useSelectionAsk } from "../../hooks/use-selection-ask";

interface SelectionAskChipProps {
  enabled: boolean;
  onAsk: (selectedText: string) => void;
}

export function SelectionAskChip({ enabled, onAsk }: SelectionAskChipProps) {
  const { anchor, clear } = useSelectionAsk(enabled);
  if (!anchor) return null;
  return (
    <button
      type="button"
      onPointerDown={(event) => event.preventDefault()}
      onClick={() => {
        onAsk(anchor.text);
        clear();
        window.getSelection()?.removeAllRanges();
      }}
      style={{ top: anchor.top, left: anchor.left }}
      className="fixed z-50 inline-flex -translate-x-1/2 cursor-pointer items-center gap-1.5 rounded-pill border border-hairline bg-surface px-3 py-1.5 text-xs font-medium text-ink-primary shadow-button transition-colors duration-150 hover:border-strong hover:bg-canvas"
    >
      <IconMessageQuestion size={13} stroke={1.5} className="text-ink-muted" />
      <span>问 IC</span>
    </button>
  );
}

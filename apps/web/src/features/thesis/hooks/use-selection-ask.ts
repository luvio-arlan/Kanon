"use client";

import { hasLocalOnlyMarker } from "@kanon/core";
import { useEffect, useState } from "react";

const MIN_SELECTION_LENGTH = 4;
const MAX_QUOTE_LENGTH = 160;

export interface SelectionAnchor {
  text: string;
  top: number;
  left: number;
}

function isExcluded(node: Node | null): boolean {
  const el = node instanceof Element ? node : node?.parentElement;
  return Boolean(
    el?.closest("input, textarea, [contenteditable='true'], [role='dialog'], [data-agent-dock]"),
  );
}

function readSelection(): SelectionAnchor | null {
  const selection = window.getSelection();
  if (!selection || selection.isCollapsed || selection.rangeCount === 0) return null;
  const text = selection.toString().replace(/\s+/g, " ").trim();
  if (
    text.length < MIN_SELECTION_LENGTH ||
    hasLocalOnlyMarker(text) ||
    Array.from(document.querySelectorAll("[data-local-only]")).some((el) =>
      selection.containsNode(el, true),
    ) ||
    isExcluded(selection.anchorNode) ||
    isExcluded(selection.focusNode)
  )
    return null;
  const rect = selection.getRangeAt(0).getBoundingClientRect();
  if (rect.width === 0 && rect.height === 0) return null;
  if (rect.bottom < 0 || rect.top > window.innerHeight) return null;
  return {
    text,
    top: Math.min(window.innerHeight - 48, rect.bottom + 8),
    left: Math.max(52, Math.min(window.innerWidth - 52, rect.left + rect.width / 2)),
  };
}

export function quoteQuestion(text: string): string {
  const quote = text.length > MAX_QUOTE_LENGTH ? `${text.slice(0, MAX_QUOTE_LENGTH)}…` : text;
  return `关于「${quote}」：`;
}

export function useSelectionAsk(enabled: boolean): {
  anchor: SelectionAnchor | null;
  clear: () => void;
} {
  const [anchor, setAnchor] = useState<SelectionAnchor | null>(null);
  useEffect(() => {
    if (!enabled) return;
    const update = () => setAnchor(readSelection());
    let frame = 0;
    const reposition = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() =>
        setAnchor((current) => (current ? readSelection() : null)),
      );
    };
    const dismiss = () => setAnchor(null);
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") dismiss();
    };
    document.addEventListener("selectionchange", update);

    document.addEventListener("keydown", onKey);
    window.addEventListener("scroll", reposition, true);
    return () => {
      document.removeEventListener("selectionchange", update);
      cancelAnimationFrame(frame);

      document.removeEventListener("keydown", onKey);
      window.removeEventListener("scroll", reposition, true);
    };
  }, [enabled]);
  return { anchor: enabled ? anchor : null, clear: () => setAnchor(null) };
}

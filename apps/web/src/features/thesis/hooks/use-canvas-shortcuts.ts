"use client";

import { useEffect } from "react";
import {
  ignoreKey,
  ignorePlainShortcut,
  matchesCommand,
  overlayVisible,
} from "@/shared/lib/shortcuts";
import type { StepId } from "../components/canvas-chrome";

function canToggleAgent() {
  return (
    !overlayVisible() ||
    Boolean(document.querySelector('[role="dialog"] [aria-label="投委会质询问题"]'))
  );
}

function isAgentKey(event: KeyboardEvent) {
  return matchesCommand(event, "j") && canToggleAgent();
}

function shouldIgnoreShortcut(event: KeyboardEvent, disabled: boolean): boolean {
  return disabled || ignorePlainShortcut(event);
}

function dispatchShortcut(
  key: string,
  event: KeyboardEvent,
  handlers: {
    onSelectStep: (step: StepId) => void;
    onToggleFocus: () => void;
    onCycleThesis: (delta: -1 | 1) => void;
  },
) {
  if (key >= "1" && key <= "5") {
    handlers.onSelectStep(Number(key) as StepId);
    return;
  }
  if (key === "f") {
    event.preventDefault();
    handlers.onToggleFocus();
    return;
  }
  if (key === "[" || key === "]") event.preventDefault();
  if (key === "[") handlers.onCycleThesis(-1);
  if (key === "]") handlers.onCycleThesis(1);
}

export function useCanvasShortcuts(params: {
  disabled: boolean;
  onSelectStep: (step: StepId) => void;
  onToggleFocus: () => void;
  onToggleAgent: () => void;
  onCycleThesis: (delta: -1 | 1) => void;
}) {
  const { disabled, onSelectStep, onToggleFocus, onToggleAgent, onCycleThesis } = params;

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (ignoreKey(event)) return;
      if (isAgentKey(event)) {
        event.preventDefault();
        onToggleAgent();
        return;
      }
      if (shouldIgnoreShortcut(event, disabled) || overlayVisible()) return;
      dispatchShortcut(event.key.toLowerCase(), event, {
        onSelectStep,
        onToggleFocus,
        onCycleThesis,
      });
    }

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [disabled, onSelectStep, onToggleFocus, onToggleAgent, onCycleThesis]);
}

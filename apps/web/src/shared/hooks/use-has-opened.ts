"use client";

import { useLayoutEffect, useState } from "react";
import { ignoreKey, matchesCommand, overlayVisible } from "../lib/shortcuts";

export function useHasOpened(open: boolean): boolean {
  const [everOpened, setEverOpened] = useState(open);
  if (open && !everOpened) {
    setEverOpened(true);
  }
  return everOpened;
}

export function useCommandShortcut(open: boolean, onOpenChange: (next: boolean) => void): void {
  useLayoutEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (!matchesCommand(event, "k") || ignoreKey(event)) return;
      event.preventDefault();
      if (open || !overlayVisible()) onOpenChange(!open);
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [open, onOpenChange]);
}

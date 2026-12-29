"use client";

import { useCallback, useState, useSyncExternalStore } from "react";

export const AGENT_DOCK_QUERY = "(min-width: 1440px)";

function subscribe(onChange: () => void) {
  const media = window.matchMedia(AGENT_DOCK_QUERY);
  media.addEventListener("change", onChange);
  return () => media.removeEventListener("change", onChange);
}

export function useAgentSurface(open: boolean, onClose: () => void) {
  const wide = useSyncExternalStore(
    subscribe,
    () => window.matchMedia(AGENT_DOCK_QUERY).matches,
    () => false,
  );
  const [expanded, setExpanded] = useState(false);
  const docked = open && wide && !expanded;
  const close = useCallback(() => {
    setExpanded(false);
    onClose();
  }, [onClose]);
  return { docked, sheetOpen: open && !docked, expanded, setExpanded, close };
}

"use client";

import { useCallback, useEffect, useState } from "react";
import { moveRoom } from "../../lib/room-motion";

const SIDEBAR_STORAGE_KEY = "kanon:sidebar-collapsed";
let knownPreference: boolean | null = null;

function readCollapsedPreference(): boolean {
  try {
    return window.localStorage.getItem(SIDEBAR_STORAGE_KEY) === "1";
  } catch (err) {
    void err;
    return false;
  }
}

function writeCollapsedPreference(next: boolean): void {
  try {
    window.localStorage.setItem(SIDEBAR_STORAGE_KEY, next ? "1" : "0");
  } catch (err) {
    void err;
  }
}

export function usePersistedCollapse() {
  const [collapsed, setCollapsed] = useState(() => knownPreference ?? false);
  useEffect(() => {
    knownPreference ??= readCollapsedPreference();
    setCollapsed(knownPreference);
  }, []);
  const toggleCollapse = useCallback(() => {
    const next = !(knownPreference ?? readCollapsedPreference());
    knownPreference = next;
    writeCollapsedPreference(next);
    moveRoom("room-reflow", () => setCollapsed(next));
  }, []);
  return { collapsed, toggleCollapse };
}

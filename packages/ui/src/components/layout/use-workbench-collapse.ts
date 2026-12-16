"use client";

import { useCallback, useEffect, useState } from "react";

const SIDEBAR_STORAGE_KEY = "kanon:sidebar-collapsed";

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
  const [collapsed, setCollapsed] = useState(false);
  useEffect(() => {
    if (readCollapsedPreference()) setCollapsed(true);
  }, []);
  const toggleCollapse = useCallback(() => {
    setCollapsed((prev) => {
      const next = !prev;
      writeCollapsedPreference(next);
      return next;
    });
  }, []);
  return { collapsed, toggleCollapse };
}

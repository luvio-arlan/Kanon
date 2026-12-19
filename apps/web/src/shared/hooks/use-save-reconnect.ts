"use client";

import { useEffect } from "react";
import { registerSessionExpiryFlusher } from "../lib/account/session-expiry";
import { persistPendingDraft, type SchedulerRefs } from "../lib/autosave/autosave-engine";
import { RETRY_ON_RECONNECT } from "../lib/network/save-failure";

export function useSaveReconnectAndExpiry<T>(
  refs: React.RefObject<SchedulerRefs<T>>,
  flush: () => Promise<void>,
) {
  useEffect(() => {
    const unregister = registerSessionExpiryFlusher(() => persistPendingDraft(refs.current));
    const onOnline = () => {
      const r = refs.current;
      if (r.lastStatus !== "error" || !r.lastFailure) return;
      if (RETRY_ON_RECONNECT.has(r.lastFailure.reason)) void flush();
    };
    window.addEventListener("online", onOnline);
    return () => {
      unregister();
      window.removeEventListener("online", onOnline);
    };
  }, [refs, flush]);
}

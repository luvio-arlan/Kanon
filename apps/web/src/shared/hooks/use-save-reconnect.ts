"use client";

import { useEffect } from "react";
import { registerSessionExpiryFlusher } from "../lib/account/session-expiry";
import { persistPendingDraft, type SchedulerRefs } from "../lib/autosave/autosave-engine";
import { registerDraftSave } from "../lib/autosave/sign-out";
import { isDraftEqual, stableDraftHash } from "../lib/draft-storage";
import { RETRY_ON_RECONNECT } from "../lib/network/save-failure";

export function useSaveReconnectAndExpiry<T>(
  refs: React.RefObject<SchedulerRefs<T>>,
  flush: () => Promise<void>,
) {
  useEffect(() => {
    const unregister = registerSessionExpiryFlusher(() => persistPendingDraft(refs.current));
    const stop = registerDraftSave(async () => {
      const r = refs.current;
      if (!r.cancelled) await flush();
      return (
        r.cancelled ||
        isDraftEqual(r.draft, r.serverValue) ||
        stableDraftHash(r.draft) === r.lastSavedHash
      );
    });
    const onOnline = () => {
      const r = refs.current;
      if (r.lastStatus !== "error" || !r.lastFailure) return;
      if (RETRY_ON_RECONNECT.has(r.lastFailure.reason)) void flush();
    };
    window.addEventListener("online", onOnline);
    return () => {
      stop();
      unregister();
      window.removeEventListener("online", onOnline);
    };
  }, [refs, flush]);
}

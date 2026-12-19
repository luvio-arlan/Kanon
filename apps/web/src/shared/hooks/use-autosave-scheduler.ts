"use client";

import { useCallback, useEffect, useRef } from "react";
import { toast } from "sonner";
import {
  type AutoSaveSchedulerOptions,
  type AutoSaveStatus,
  type AutoSaveSyncListener,
  cancelScheduler,
  cleanupScheduler,
  clearTimer,
  createSchedulerRefs,
  runPersistPass,
  type SchedulerRefs,
  syncDraftTimer,
  syncSchedulerRefs,
} from "../lib/autosave/autosave-engine";
import {
  DRAFT_STORAGE_FAILURE_MESSAGE,
  setDraftStorageFailureHandler,
  stableDraftHash,
} from "../lib/draft-storage";
import { useOnUnmount } from "./use-on-unmount";
import { useSaveReconnectAndExpiry } from "./use-save-reconnect";

export type { AutoSaveSchedulerOptions, AutoSaveStatus, AutoSaveSyncListener };

setDraftStorageFailureHandler(() => {
  toast.warning(DRAFT_STORAGE_FAILURE_MESSAGE, { id: "draft-storage-failed", duration: 10_000 });
});

export function useAutoSaveScheduler<T>(opts: AutoSaveSchedulerOptions<T>) {
  const { canSave, debounceMs, draft, isDirty, serverVersion, storageKey } = opts;
  const refs = useRef<SchedulerRefs<T>>(createSchedulerRefs(opts));
  refs.current.unmounted = false;
  syncSchedulerRefs(refs.current, opts);

  const dirtyKey = useRef<string | null>(null);
  const flush = useCallback(async () => {
    const r = refs.current;
    r.debounceTimer = clearTimer(r.debounceTimer);
    r.storageTimer = clearTimer(r.storageTimer);
    await runPersistPass(r, flush, true);
  }, []);

  const cancel = useCallback(() => cancelScheduler(refs.current), []);
  useSaveReconnectAndExpiry(refs, flush);

  useOnUnmount(() => cleanupScheduler(refs.current));

  useEffect(() => {
    const r = refs.current;
    r.unmounted = false;
    if (!isDirty && dirtyKey.current !== storageKey) return;
    dirtyKey.current = isDirty ? storageKey : null;
    syncDraftTimer(r, { canSave, debounceMs, draft, isDirty, serverVersion, storageKey }, flush);
    return () => {
      r.debounceTimer = clearTimer(r.debounceTimer);
      r.storageTimer = clearTimer(r.storageTimer);
    };
  }, [canSave, debounceMs, draft, isDirty, serverVersion, storageKey, flush]);

  return {
    flush,
    cancel,
    isSelfSaveAck: (candidate: T) => {
      const h = stableDraftHash(candidate);
      return (
        (refs.current.lastSubmittedHash !== null && h === refs.current.lastSubmittedHash) ||
        (refs.current.lastSavedHash !== null && h === refs.current.lastSavedHash)
      );
    },
    clearSelfSaveAck: () => {
      refs.current.lastSubmittedHash = null;
    },
    resetSavedMarker: () => {
      refs.current.lastSavedHash = null;
    },
  };
}

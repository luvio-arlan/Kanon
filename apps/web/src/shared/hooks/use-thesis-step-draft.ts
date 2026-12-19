"use client";

import { createContext, useContext, useEffect } from "react";
import { isDraftEqual } from "../lib/draft-storage";
import type { SaveOutcome } from "../lib/network/save-failure";
import {
  type AutoSaveStatus,
  type AutoSaveSyncListener,
  useAutoSaveScheduler,
} from "./use-autosave-scheduler";
import { useDirtyGuard } from "./use-dirty-guard";
import { useDraftState } from "./use-draft-state";

export type { AutoSaveStatus, AutoSaveSyncListener };

export const DraftOwner = createContext<string | null>(null);

export interface UseThesisStepDraftOptions<T> {
  storageKey: string;
  serverValue: T;
  serverVersion: string;
  canSave?: boolean;
  canSaveDraft?: (draft: T) => boolean;
  debounceMs?: number;
  onSave: (draft: T) => Promise<SaveOutcome>;
  onSyncChange?: AutoSaveSyncListener;
  validateStored?: (candidate: unknown) => candidate is T;
}

export function useThesisStepDraft<T>(options: UseThesisStepDraftOptions<T>) {
  const { serverValue, serverVersion } = options;
  const owner = useContext(DraftOwner);
  const storageKey = `${options.storageKey}:${owner}`;
  const { draft, setDraft, setDraftRaw, track } = useDraftState(
    options,
    storageKey,
    owner !== null,
  );
  const isDirty = owner !== null && !isDraftEqual(draft, serverValue);
  const resolvedCanSave =
    owner !== null &&
    (options.canSave ?? true) &&
    (options.canSaveDraft ? options.canSaveDraft(draft) : true);
  const scheduler = useAutoSaveScheduler({
    ...options,
    storageKey,
    draft,
    isDirty,
    canSave: resolvedCanSave,
    debounceMs: options.debounceMs ?? 350,
  });
  useDirtyGuard({ dirty: isDirty, canSave: resolvedCanSave, onSave: scheduler.flush });

  useEffect(() => {
    const state = track.current;
    if (state.version === serverVersion) return;
    const wasClean = isDraftEqual(draft, state.server);
    state.version = serverVersion;
    state.server = serverValue;
    if (scheduler.isSelfSaveAck(serverValue)) return scheduler.clearSelfSaveAck();
    if (wasClean || !isDirty) {
      scheduler.resetSavedMarker();
      setDraftRaw(serverValue);
    }
  }, [track, draft, isDirty, scheduler, serverValue, serverVersion, setDraftRaw]);

  return { draft, setDraft, isDirty, save: scheduler.flush, cancel: scheduler.cancel };
}

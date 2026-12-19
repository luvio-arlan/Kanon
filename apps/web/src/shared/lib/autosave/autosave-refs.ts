import type { SaveFailure, SaveOutcome } from "../network/save-failure";

export type AutoSaveStatus = "idle" | "saving" | "saved" | "error";

export type AutoSaveSyncListener = (
  status: AutoSaveStatus,
  flush: (() => Promise<void>) | null,
  failure?: SaveFailure | null,
) => void;

export interface AutoSaveSchedulerOptions<T> {
  storageKey: string;
  draft: T;
  serverValue: T;
  serverVersion: string;
  isDirty: boolean;
  canSave: boolean;
  debounceMs: number;
  onSave: (draft: T) => Promise<SaveOutcome>;
  onSyncChange?: AutoSaveSyncListener;
}

export interface SchedulerRefs<T> {
  draft: T;
  serverValue: T;
  serverVersion: string;
  canSave: boolean;
  storageKey: string;
  onSave: (draft: T) => Promise<SaveOutcome>;
  onSyncChange?: AutoSaveSyncListener;
  unmounted: boolean;
  cancelled: boolean;
  lastFailure: SaveFailure | null;
  inFlight: Promise<void> | null;
  queued: boolean;
  lastStatus: AutoSaveStatus;
  lastSubmittedHash: string | null;
  lastSavedHash: string | null;
  debounceTimer: ReturnType<typeof setTimeout> | null;
  storageTimer: ReturnType<typeof setTimeout> | null;
  spinnerDelayTimer: ReturnType<typeof setTimeout> | null;
  savedResetTimer: ReturnType<typeof setTimeout> | null;
}

export function createSchedulerRefs<T>(opts: AutoSaveSchedulerOptions<T>): SchedulerRefs<T> {
  return {
    draft: opts.draft,
    serverValue: opts.serverValue,
    serverVersion: opts.serverVersion,
    canSave: opts.canSave,
    storageKey: opts.storageKey,
    onSave: opts.onSave,
    onSyncChange: opts.onSyncChange,
    unmounted: false,
    cancelled: false,
    lastFailure: null,
    inFlight: null,
    queued: false,
    lastStatus: "idle",
    lastSubmittedHash: null,
    lastSavedHash: null,
    debounceTimer: null,
    storageTimer: null,
    spinnerDelayTimer: null,
    savedResetTimer: null,
  };
}

export function syncSchedulerRefs<T>(r: SchedulerRefs<T>, opts: AutoSaveSchedulerOptions<T>) {
  r.draft = opts.draft;
  r.serverValue = opts.serverValue;
  r.serverVersion = opts.serverVersion;
  r.canSave = opts.canSave;
  r.storageKey = opts.storageKey;
  r.onSave = opts.onSave;
  r.onSyncChange = opts.onSyncChange;
}

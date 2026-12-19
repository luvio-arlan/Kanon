import {
  clearStoredDraft,
  isDraftEqual,
  readStoredDraft,
  stableDraftHash,
  writeStoredDraft,
} from "../draft-storage";
import { classifyThrownSave, isSaveFailure, type SaveFailure } from "../network/save-failure";
import type { AutoSaveStatus, SchedulerRefs } from "./autosave-refs";

export type {
  AutoSaveSchedulerOptions,
  AutoSaveStatus,
  AutoSaveSyncListener,
  SchedulerRefs,
} from "./autosave-refs";
export { createSchedulerRefs, syncSchedulerRefs } from "./autosave-refs";

const SPINNER_DELAY_MS = 160;
const SAVED_VISIBLE_MS = 1600;

export function clearTimer(timer: ReturnType<typeof setTimeout> | null): null {
  if (timer) clearTimeout(timer);
  return null;
}

function notifyStatus<T>(
  r: SchedulerRefs<T>,
  status: AutoSaveStatus,
  flush: (() => Promise<void>) | null,
) {
  if (r.unmounted && status !== "error") return;
  if (r.lastStatus === status && status !== "error") return;
  r.lastStatus = status;
  if (status !== "error") r.lastFailure = null;
  r.onSyncChange?.(status, flush, status === "error" ? r.lastFailure : null);
}

export async function executeSave<T>(
  r: Pick<SchedulerRefs<T>, "onSave">,
  snapshot: T,
): Promise<SaveFailure | null> {
  try {
    const outcome = await r.onSave(snapshot);
    if (isSaveFailure(outcome)) return outcome;
    if (outcome !== false) return null;
    if (typeof navigator !== "undefined" && navigator.onLine === false) {
      return classifyThrownSave(null);
    }
    return { ok: false, reason: "rejected", message: "保存未完成，请重试" };
  } catch (err) {
    return classifyThrownSave(err);
  }
}

function scheduleSpinner<T>(
  r: SchedulerRefs<T>,
  flushSelf: () => Promise<void>,
  immediate: boolean,
) {
  r.spinnerDelayTimer = clearTimer(r.spinnerDelayTimer);
  if (immediate) {
    notifyStatus(r, "saving", flushSelf);
    return;
  }
  r.spinnerDelayTimer = setTimeout(() => {
    r.spinnerDelayTimer = null;
    if (r.inFlight) notifyStatus(r, "saving", flushSelf);
  }, SPINNER_DELAY_MS);
}

function isAnyDraft(candidate: unknown): candidate is unknown {
  return candidate !== undefined;
}

function markSaveSettled<T>(r: SchedulerRefs<T>, serialized: string) {
  if (r.unmounted) {
    const stored = readStoredDraft(r.storageKey, isAnyDraft);
    if (stored && stableDraftHash(stored.value) === serialized) clearStoredDraft(r.storageKey);
    return;
  }
  clearStoredDraft(r.storageKey);
  notifyStatus(r, "saved", null);
  r.savedResetTimer = clearTimer(r.savedResetTimer);
  r.savedResetTimer = setTimeout(() => {
    r.savedResetTimer = null;
    notifyStatus(r, "idle", null);
  }, SAVED_VISIBLE_MS);
}

export async function runPersistPass<T>(
  r: SchedulerRefs<T>,
  flushSelf: () => Promise<void>,
  immediateSpinner = false,
): Promise<void> {
  if (r.inFlight) {
    writeStoredDraft(r.storageKey, r.serverVersion, r.draft);
    r.queued = true;
    return r.inFlight;
  }
  r.inFlight = drainSaves(r, flushSelf, immediateSpinner).finally(() => {
    r.inFlight = null;
  });
  return r.inFlight;
}

async function drainSaves<T>(
  r: SchedulerRefs<T>,
  flushSelf: () => Promise<void>,
  immediateSpinner: boolean,
) {
  const snapshot = r.draft;
  const serialized = stableDraftHash(snapshot);
  if (!r.canSave || isDraftEqual(snapshot, r.serverValue) || serialized === r.lastSavedHash) {
    if (r.lastStatus === "saving") notifyStatus(r, "idle", null);
    return;
  }
  r.savedResetTimer = clearTimer(r.savedResetTimer);
  writeStoredDraft(r.storageKey, r.serverVersion, snapshot);
  r.queued = false;
  r.lastSubmittedHash = serialized;
  scheduleSpinner(r, flushSelf, immediateSpinner);

  const failure = await executeSave(r, snapshot).finally(() => {
    r.spinnerDelayTimer = clearTimer(r.spinnerDelayTimer);
  });
  if (failure) {
    r.lastSubmittedHash = null;
    r.lastFailure = failure;
    notifyStatus(r, "error", flushSelf);
    return;
  }
  r.lastSavedHash = serialized;
  if (stableDraftHash(r.draft) === serialized) {
    markSaveSettled(r, serialized);
    return;
  }
  writeStoredDraft(r.storageKey, r.serverVersion, r.draft);
  if (!r.queued || !r.canSave) {
    notifyStatus(r, "idle", r.canSave ? flushSelf : null);
    return;
  }
  await drainSaves(r, flushSelf, immediateSpinner);
}

export function syncDraftTimer<T>(
  r: SchedulerRefs<T>,
  params: {
    storageKey: string;
    draft: T;
    serverVersion: string;
    isDirty: boolean;
    canSave: boolean;
    debounceMs: number;
  },
  flush: () => Promise<void>,
) {
  r.debounceTimer = clearTimer(r.debounceTimer);
  r.storageTimer = clearTimer(r.storageTimer);
  if (!params.isDirty || stableDraftHash(params.draft) === r.lastSavedHash) {
    clearStoredDraft(params.storageKey);
    if (!r.inFlight && r.lastStatus !== "saved") notifyStatus(r, "idle", null);
    return;
  }
  r.storageTimer = setTimeout(() => {
    r.storageTimer = null;
    writeStoredDraft(params.storageKey, params.serverVersion, params.draft);
  }, 180);
  if (!params.canSave) {
    if (!r.inFlight) notifyStatus(r, "idle", null);
    return;
  }
  r.savedResetTimer = clearTimer(r.savedResetTimer);
  const nextStatus: AutoSaveStatus = r.inFlight && r.lastStatus === "saving" ? "saving" : "idle";
  r.lastStatus = nextStatus;
  r.lastFailure = null;
  if (!r.unmounted) r.onSyncChange?.(nextStatus, flush, null);
  r.debounceTimer = setTimeout(() => {
    r.debounceTimer = null;
    void runPersistPass(r, flush);
  }, params.debounceMs);
}

export function cancelScheduler<T>(r: SchedulerRefs<T>) {
  r.debounceTimer = clearTimer(r.debounceTimer);
  r.storageTimer = clearTimer(r.storageTimer);
  r.savedResetTimer = clearTimer(r.savedResetTimer);
  r.queued = false;
  r.lastSubmittedHash = null;
}

export function persistPendingDraft<T>(r: SchedulerRefs<T>) {
  if (isDraftEqual(r.draft, r.serverValue) || stableDraftHash(r.draft) === r.lastSavedHash) return;
  writeStoredDraft(r.storageKey, r.serverVersion, r.draft);
}

export function cleanupScheduler<T>(r: SchedulerRefs<T>) {
  const hadPendingStorage = r.storageTimer !== null;
  r.unmounted = true;
  r.debounceTimer = clearTimer(r.debounceTimer);
  r.storageTimer = clearTimer(r.storageTimer);
  r.spinnerDelayTimer = clearTimer(r.spinnerDelayTimer);
  r.savedResetTimer = clearTimer(r.savedResetTimer);
  if (hadPendingStorage && !isDraftEqual(r.draft, r.serverValue)) {
    writeStoredDraft(r.storageKey, r.serverVersion, r.draft);
  }
}

import assert from "node:assert/strict";
import test from "node:test";
import {
  type AutoSaveStatus,
  cancelScheduler,
  createSchedulerRefs,
  runPersistPass,
  syncDraftTimer,
} from "./autosave-engine";

test("cancelScheduler prevents debounced save from firing after explicit action", async () => {
  let savedCount = 0;
  const refs = createSchedulerRefs({
    storageKey: "test:step1",
    draft: { status: "active", notes: "edited" },
    serverValue: { status: "active", notes: "" },
    serverVersion: "v1",
    isDirty: true,
    canSave: true,
    debounceMs: 25,
    onSave: async () => {
      savedCount += 1;
      return true;
    },
  });
  const flush = async () => runPersistPass(refs, flush, true);
  syncDraftTimer(
    refs,
    {
      storageKey: "test:step1",
      draft: refs.draft,
      serverVersion: "v1",
      isDirty: true,
      canSave: true,
      debounceMs: 25,
    },
    flush,
  );
  cancelScheduler(refs);
  await new Promise((r) => setTimeout(r, 60));
  assert.equal(savedCount, 0);
});

test("runPersistPass notifies error with retry callback even after step unmount", async () => {
  const seen: Array<{ status: AutoSaveStatus; hasFlush: boolean }> = [];
  const refs = createSchedulerRefs({
    storageKey: "test:step2",
    draft: { title: "updated" },
    serverValue: { title: "initial" },
    serverVersion: "v1",
    isDirty: true,
    canSave: true,
    debounceMs: 20,
    onSave: async () => false,
    onSyncChange: (status, flush) => {
      seen.push({ status, hasFlush: flush !== null });
    },
  });
  refs.unmounted = true;
  const flush = async () => runPersistPass(refs, flush, true);
  await flush();
  assert.deepEqual(seen, [{ status: "error", hasFlush: true }]);
});

test("an invalid draft survives internal navigation even when effect cleanup already cleared its timer", async (t) => {
  const { cleanupScheduler } = await import("./autosave-engine");
  const writes: string[] = [];
  Object.defineProperty(globalThis, "window", {
    value: { localStorage: { setItem: (_key: string, value: string) => writes.push(value) } },
    configurable: true,
  });
  t.after(() => {
    Reflect.deleteProperty(globalThis, "window");
  });
  const refs = createSchedulerRefs({
    storageKey: "step",
    draft: "edited",
    serverValue: "old",
    serverVersion: "v1",
    isDirty: true,
    canSave: false,
    debounceMs: 350,
    onSave: async () => false,
  });
  cleanupScheduler(refs);
  assert.deepEqual(
    writes.map((v) => JSON.parse(v)),
    [{ baseVersion: "v1", value: "edited" }],
  );
});

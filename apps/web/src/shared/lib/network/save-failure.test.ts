import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { executeSave } from "../autosave/autosave-engine";
import { setDraftStorageFailureHandler, writeStoredDraft } from "../draft-storage";
import { classifyFetchFailure, describeSaveFailure } from "./save-failure";

afterEach(() => {
  Reflect.deleteProperty(globalThis, "window");
  Reflect.deleteProperty(globalThis, "navigator");
  setDraftStorageFailureHandler(null);
});

test("autosave failures say whether they were offline, a conflict or rate limited", async () => {
  assert.equal(classifyFetchFailure({ status: 409, error: "冲突" }).reason, "conflict");
  assert.equal(
    classifyFetchFailure({ status: 429, error: "频繁", retryAfterSec: 9 }).reason,
    "rate_limited",
  );
  assert.equal(
    classifyFetchFailure({ status: 0, code: "OFFLINE", error: "离线" }).reason,
    "offline",
  );
  assert.equal(classifyFetchFailure({ status: 408, error: "超时" }).reason, "timeout");
  assert.equal(classifyFetchFailure({ status: 503, error: "异常" }).reason, "server");
  assert.match(
    describeSaveFailure(classifyFetchFailure({ status: 429, error: "频繁", retryAfterSec: 9 })) ??
      "",
    /请求过多.*9 秒/,
  );
});

test("executeSave keeps the reason instead of swallowing it", async () => {
  const conflict = await executeSave(
    {
      onSave: async () => ({
        ok: false as const,
        reason: "conflict" as const,
        message: "远端已更新",
      }),
    },
    {},
  );
  assert.equal(conflict?.reason, "conflict");
  Object.defineProperty(globalThis, "navigator", { value: { onLine: false }, configurable: true });
  const thrown = await executeSave(
    {
      onSave: async () => {
        throw new TypeError("Failed to fetch");
      },
    },
    {},
  );
  assert.equal(thrown?.reason, "offline");
  assert.equal(await executeSave({ onSave: async () => true }, {}), null);
});

test("a local draft that cannot be written is reported, not silently dropped", () => {
  Object.assign(globalThis, {
    window: {
      localStorage: {
        setItem() {
          throw new DOMException("quota", "QuotaExceededError");
        },
      },
    },
  });
  const failed: string[] = [];
  setDraftStorageFailureHandler((key) => failed.push(key));
  assert.equal(writeStoredDraft("kanon-draft:t:step1", "v1", { a: 1 }), false);
  assert.deepEqual(failed, ["kanon-draft:t:step1"]);
});

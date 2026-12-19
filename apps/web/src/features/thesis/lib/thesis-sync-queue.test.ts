import assert from "node:assert/strict";
import test from "node:test";
import { createDeferredThesisSync } from "./thesis-sync-queue";

function harness(pending: { value: boolean }) {
  const queue: Array<() => void> = [];
  const log: string[] = [];
  const sync = createDeferredThesisSync({
    hasPendingDraft: () => pending.value,
    refresh: async () => {
      log.push("refresh");
    },
    onDeferred: () => log.push("deferred"),
    schedule: (fn) => {
      queue.push(fn);
      return queue.length;
    },
    cancel: () => {},
  });
  return { sync, queue, log };
}

test("a cross-tab update that arrives during a pending draft is retried, not dropped", async () => {
  const pending = { value: true };
  const { sync, queue, log } = harness(pending);
  sync.request();
  assert.deepEqual(log, ["deferred"]);
  queue.shift()?.();
  assert.deepEqual(log, ["deferred"]);
  pending.value = false;
  queue.shift()?.();
  await Promise.resolve();
  assert.deepEqual(log, ["deferred", "refresh"]);
});

test("repeated signals while waiting collapse into one retry and dispose stops it", () => {
  const pending = { value: true };
  const { sync, queue, log } = harness(pending);
  sync.request();
  sync.request();
  assert.equal(queue.length, 1);
  sync.dispose();
  pending.value = false;
  queue.shift()?.();
  assert.deepEqual(log, ["deferred"]);
});

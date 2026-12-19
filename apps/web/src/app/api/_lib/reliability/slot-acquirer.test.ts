import assert from "node:assert/strict";
import test from "node:test";
import { acquireSlotOrThrow, createMemoryWindowLimiter, SlotExhaustedError } from "./slot-acquirer";

function deps(overrides: Partial<Parameters<typeof acquireSlotOrThrow>[0]>) {
  const events: string[] = [];
  return {
    events,
    value: {
      consume: async () => false,
      consumeFallback: () => false,
      wait: async () => {},
      onStoreError: () => events.push("store-error"),
      onExhausted: (n: number) => events.push(`exhausted:${n}`),
      ...overrides,
    },
  };
}

test("exhausted SEC slots throw and log instead of letting the request through", async () => {
  const d = deps({ attempts: 3 });
  await assert.rejects(acquireSlotOrThrow(d.value), SlotExhaustedError);
  assert.deepEqual(d.events, ["exhausted:3"]);
});

test("store failure falls back to the bounded in-process limiter, not an open gate", async () => {
  const limiter = createMemoryWindowLimiter(() => 0);
  const d = deps({
    attempts: 2,
    consume: async () => {
      throw new Error("db down");
    },
    consumeFallback: () => limiter.consume("sec", 1, 1000),
  });
  await acquireSlotOrThrow(d.value);
  await assert.rejects(acquireSlotOrThrow(d.value), SlotExhaustedError);
  assert.equal(d.events.filter((e) => e === "store-error").length, 3);
});

test("a granted slot resolves without waiting", async () => {
  let waits = 0;
  const d = deps({
    consume: async () => true,
    wait: async () => {
      waits += 1;
    },
  });
  await acquireSlotOrThrow(d.value);
  assert.equal(waits, 0);
});

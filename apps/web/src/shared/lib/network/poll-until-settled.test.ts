import assert from "node:assert/strict";
import test from "node:test";
import { describePendingTimeout, pollUntilSettled } from "./poll-until-settled";

const noSleep = async () => {};

test("polling stops with a timeout outcome instead of spinning forever", async () => {
  let calls = 0;
  const outcome = await pollUntilSettled({
    fetchOnce: async () => {
      calls += 1;
      return { ok: true as const, data: { status: "pending" } };
    },
    isPending: (v) => v.status === "pending",
    maxAttempts: 3,
    sleep: noSleep,
  });
  assert.equal(outcome?.kind, "timeout");
  assert.equal(calls, 4);
  assert.match(describePendingTimeout("跨期对照"), /重试/);
});

test("polling returns the settled value and surfaces fetch failures", async () => {
  const seq = ["pending", "ready"];
  const settled = await pollUntilSettled({
    fetchOnce: async () => ({ ok: true as const, data: { status: seq.shift() ?? "ready" } }),
    isPending: (v) => v.status === "pending",
    sleep: noSleep,
  });
  assert.deepEqual(settled, { kind: "settled", value: { status: "ready" } });
  const failed = await pollUntilSettled({
    fetchOnce: async () => ({ ok: false as const, error: "网络连接失败" }),
    isPending: () => true,
    sleep: noSleep,
  });
  assert.deepEqual(failed, { kind: "failed", error: "网络连接失败" });
});

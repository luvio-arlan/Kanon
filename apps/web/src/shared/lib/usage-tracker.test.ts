import assert from "node:assert/strict";
import test from "node:test";
import { flushUsage, preloadUsageTransport, trackUsage } from "./usage-tracker";

test("usage retries transient failures without exposing thesis identifiers or duplicating concurrent counts", async (t) => {
  const requests: unknown[] = [];
  const realFetch = globalThis.fetch;
  Object.defineProperty(globalThis, "window", {
    value: { location: { pathname: "/thesis/th_12345" }, localStorage: { getItem: () => null } },
    configurable: true,
  });
  t.after(() => {
    globalThis.fetch = realFetch;
    Reflect.deleteProperty(globalThis, "window");
  });
  globalThis.fetch = async (_url, init) => {
    requests.push(JSON.parse(String(init?.body)));
    return requests.length === 1
      ? Response.json({ error: "稍后重试" }, { status: 503 })
      : Response.json({ accepted: 1 });
  };
  await preloadUsageTransport();
  trackUsage("view", "/thesis/th_12345?step=4");
  const first = flushUsage();
  trackUsage("view", "/thesis/th_12345?step=4");
  await first;
  await flushUsage();
  await flushUsage();
  assert.deepEqual(
    requests,
    [1, 2].map((count) => ({ events: [{ kind: "view", name: "/thesis/[id]?step=4", count }] })),
  );
});

test("disabling usage drops queued views and keeps the preference on this browser", async (t) => {
  const tracker = await import("./usage-tracker");
  const values = new Map<string, string>();
  const storage = {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => values.set(key, value),
  };
  Object.defineProperty(globalThis, "window", {
    value: { location: { pathname: "/lab" }, localStorage: storage },
    configurable: true,
  });
  t.after(() => Reflect.deleteProperty(globalThis, "window"));
  trackUsage("view", "/lab");
  tracker.setUsageEnabled(false);
  assert.equal(tracker.usageEnabled(), false);
  trackUsage("view", "/lab");
  const fetchMock = t.mock.method(globalThis, "fetch", async () => Response.json({ accepted: 1 }));
  tracker.setUsageEnabled(true);
  await flushUsage();
  assert.equal(fetchMock.mock.calls.length, 0);
});

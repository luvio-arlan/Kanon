import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { z } from "zod";
import { registerSessionExpiryFlusher, resetSessionExpiryForTests } from "./account/session-expiry";
import {
  extractDownloadFilename,
  kanonFetch,
  NETWORK_FAILURE_MESSAGE,
  OFFLINE_FAILURE_MESSAGE,
  parseRetryAfter,
  triggerBlobDownload,
} from "./kanon-fetch";
import { combineAbortSignals } from "./network/abort-signals";

const Ok = z.object({ ok: z.literal(true) });
const realFetch = globalThis.fetch;
const realAny = Object.getOwnPropertyDescriptor(AbortSignal, "any");

afterEach(() => {
  globalThis.fetch = realFetch;
  if (realAny) Object.defineProperty(AbortSignal, "any", realAny);
  Reflect.deleteProperty(globalThis, "window");
  Reflect.deleteProperty(globalThis, "navigator");
  resetSessionExpiryForTests();
});

function stubNavigator(onLine: boolean) {
  Object.defineProperty(globalThis, "navigator", { value: { onLine }, configurable: true });
}

test("combineAbortSignals works on browsers without AbortSignal.any", () => {
  Object.defineProperty(AbortSignal, "any", { value: undefined, configurable: true });
  const a = new AbortController();
  const b = new AbortController();
  const combined = combineAbortSignals([a.signal, undefined, b.signal]);
  assert.ok(combined);
  assert.equal(combined.aborted, false);
  b.abort("stop");
  assert.equal(combined.aborted, true);
  assert.equal(combined.reason, "stop");
  const pre = new AbortController();
  pre.abort();
  assert.equal(combineAbortSignals([pre.signal, a.signal])?.aborted, true);
});

test("kanonFetch with timeout and caller signal does not throw without AbortSignal.any", async () => {
  Object.defineProperty(AbortSignal, "any", { value: undefined, configurable: true });
  globalThis.fetch = async () => Response.json({ ok: true });
  const res = await kanonFetch("/api/x", Ok, {
    timeoutMs: 1000,
    signal: new AbortController().signal,
  });
  assert.equal(res.ok, true);
});

test("raw browser network errors become a Chinese message", async () => {
  globalThis.fetch = async () => {
    throw new TypeError("Failed to fetch");
  };
  stubNavigator(true);
  const online = await kanonFetch("/api/x", Ok);
  assert.equal(online.ok, false);
  assert.equal(!online.ok && online.error, NETWORK_FAILURE_MESSAGE);
  stubNavigator(false);
  const offline = await kanonFetch("/api/x", Ok);
  assert.equal(!offline.ok && offline.error, OFFLINE_FAILURE_MESSAGE);
  assert.equal(!offline.ok && offline.code, "OFFLINE");
});

test("requests time out by default instead of spinning forever", async () => {
  globalThis.fetch = (_url, init) =>
    new Promise((_resolve, reject) => {
      init?.signal?.addEventListener("abort", () => reject(new Error("aborted")));
    });
  const res = await kanonFetch("/api/x", Ok, { timeoutMs: 20 });
  assert.equal(!res.ok && res.status, 408);
});

test("429 responses carry Retry-After seconds to the caller", async () => {
  globalThis.fetch = async () =>
    Response.json(
      { error: "请求过于频繁", code: "RATE_LIMITED" },
      { status: 429, headers: { "Retry-After": "17" } },
    );
  const res = await kanonFetch("/api/x", Ok);
  assert.equal(!res.ok && res.retryAfterSec, 17);
  assert.match(!res.ok ? res.error : "", /17 秒/);
  assert.equal(
    parseRetryAfter("Wed, 21 Oct 2026 07:28:30 GMT", Date.parse("2026-10-21T07:28:00Z")),
    30,
  );
});

test("401 persists drafts and sends the user to login with next", async () => {
  const assigned: string[] = [];
  Object.assign(globalThis, {
    window: {
      location: {
        pathname: "/thesis/abc",
        search: "?step=2",
        assign: (to: string) => assigned.push(to),
      },
    },
  });
  let flushed = 0;
  registerSessionExpiryFlusher(() => {
    flushed += 1;
  });
  globalThis.fetch = async () => Response.json({ error: "请先登录账号" }, { status: 401 });
  const res = await kanonFetch("/api/theses/abc", Ok, { method: "PATCH", body: {} });
  assert.equal(!res.ok && res.code, "SESSION_EXPIRED");
  assert.equal(flushed, 1);
  assert.deepEqual(assigned, [`/login?next=${encodeURIComponent("/thesis/abc?step=2")}`]);
  const loginRes = await kanonFetch("/api/auth/login", Ok, { method: "POST", body: {} });
  assert.equal(!loginRes.ok && loginRes.code, undefined);
});

test("download filenames honour RFC 5987 filename*", () => {
  assert.equal(
    extractDownloadFilename(
      `attachment; filename="export.xlsx"; filename*=UTF-8''%E8%8B%B1%E4%BC%9F%E8%BE%BE.xlsx`,
      "f.xlsx",
    ),
    "英伟达.xlsx",
  );
  assert.equal(extractDownloadFilename(`attachment; filename="a b.csv"`, "f"), "a b.csv");
  assert.equal(extractDownloadFilename(null, "fallback.csv"), "fallback.csv");
});

test("blob URLs are revoked after the click, not synchronously", () => {
  const revoked: string[] = [];
  const scheduled: Array<() => void> = [];
  const link = {
    click: () => assert.equal(revoked.length, 0),
    remove() {},
    href: "",
    download: "",
  };
  Object.assign(globalThis, {
    document: { createElement: () => link, body: { appendChild() {} } },
  });
  const realCreate = URL.createObjectURL;
  const realRevoke = URL.revokeObjectURL;
  URL.createObjectURL = () => "blob:x";
  URL.revokeObjectURL = (u: string) => revoked.push(u);
  try {
    triggerBlobDownload(new Blob(["x"]), "x.csv", (task) => scheduled.push(task));
    assert.equal(revoked.length, 0);
    for (const task of scheduled) task();
    assert.deepEqual(revoked, ["blob:x"]);
  } finally {
    URL.createObjectURL = realCreate;
    URL.revokeObjectURL = realRevoke;
    Reflect.deleteProperty(globalThis, "document");
  }
});

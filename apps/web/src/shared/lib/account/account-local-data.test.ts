import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import {
  BYOK_STORAGE_KEY,
  MARKET_STORAGE_KEY,
  readByokConfig,
  readByokPersistence,
  writeByokConfig,
  writeMarketConfig,
} from "../client-provider-storage";
import { draftStorageKey, writeStoredDraft } from "../draft-storage";
import {
  adoptSessionOwner,
  clearAccountLocalData,
  signOutAndClearLocalData,
} from "./account-local-data";

class MemoryStorage implements Storage {
  private map = new Map<string, string>();
  get length() {
    return this.map.size;
  }
  clear() {
    this.map.clear();
  }
  getItem(key: string) {
    return this.map.get(key) ?? null;
  }
  key(index: number) {
    return [...this.map.keys()][index] ?? null;
  }
  removeItem(key: string) {
    this.map.delete(key);
  }
  setItem(key: string, value: string) {
    this.map.set(key, String(value));
  }
}

let local: MemoryStorage;
let session: MemoryStorage;

beforeEach(() => {
  local = new MemoryStorage();
  session = new MemoryStorage();
  Object.assign(globalThis, { window: { localStorage: local, sessionStorage: session } });
});

function seedAccountData() {
  writeByokConfig({ provider: "gemini", apiKey: "test-key-a" });
  writeMarketConfig({ provider: "finnhub", apiKey: "test-key-b" }, "session");
  writeStoredDraft(draftStorageKey("t1", "step1"), "v1", { notes: "x" });
  writeStoredDraft(draftStorageKey("t2", "live-model"), "v1", { drivers: {} });
  local.setItem("kanon-theme", "dark");
}

test("sign-out leaves no provider keys or drafts in browser storage", async () => {
  seedAccountData();
  const res = await signOutAndClearLocalData(async () => ({ ok: true as const, status: 200 }));
  assert.equal(res.ok, true);
  for (const store of [local, session]) {
    assert.equal(store.getItem(BYOK_STORAGE_KEY), null);
    assert.equal(store.getItem(MARKET_STORAGE_KEY), null);
    for (let i = 0; i < store.length; i += 1) {
      assert.ok(!store.key(i)?.startsWith("kanon-draft:"), `draft left: ${store.key(i)}`);
    }
  }
  assert.equal(local.getItem("kanon-theme"), "dark");
});

test("a failed sign-out keeps local data so nothing is lost while still signed in", async () => {
  seedAccountData();
  await signOutAndClearLocalData(async () => ({ ok: false as const, status: 500 }));
  assert.notEqual(local.getItem(BYOK_STORAGE_KEY), null);
});

test("signing in as a different user clears the previous user's data; same user keeps drafts", () => {
  adoptSessionOwner("user-a");
  seedAccountData();
  adoptSessionOwner("user-a");
  assert.notEqual(local.getItem(draftStorageKey("t1", "step1")), null);
  adoptSessionOwner("user-b");
  assert.equal(local.getItem(draftStorageKey("t1", "step1")), null);
  assert.equal(readByokConfig(), null);
  clearAccountLocalData();
  assert.equal(local.getItem("kanon-session-owner"), null);
});

test("session-only keys live in sessionStorage and replace a stored local copy", () => {
  writeByokConfig({ provider: "openai", apiKey: "test-key-c" });
  writeByokConfig({ provider: "openai", apiKey: "test-key-c" }, "session");
  assert.equal(local.getItem(BYOK_STORAGE_KEY), null);
  assert.notEqual(session.getItem(BYOK_STORAGE_KEY), null);
  assert.equal(readByokPersistence(), "session");
  assert.equal(readByokConfig()?.apiKey, "test-key-c");
});

test("remembers only command ids in the current account session and clears them on sign-out", async () => {
  const { rememberCommand, recentGroups, readRecents } = await import("./recent-commands");
  const groups = [
    {
      heading: "档案",
      items: ["a", "b", "c", "d", "e"].map((id) => ({ id, label: "内部标题", onSelect: () => {} })),
    },
  ];
  for (const id of ["a", "b", "c", "d", "e", "d"]) rememberCommand("A", id);
  assert.deepEqual(readRecents("A"), ["d", "e", "c", "b"]);
  assert.deepEqual(readRecents("B"), []);
  assert.equal(local.length, 0);
  assert.equal(session.length, 1);
  assert.ok(!session.getItem(session.key(0) ?? "")?.includes("内部标题"));
  const ordered = recentGroups(groups, ["unknown", "c", "b"]);
  assert.deepEqual(
    ordered.map((g) => g.items.map((i) => i.id)),
    [
      ["c", "b"],
      ["a", "d", "e"],
    ],
  );
  clearAccountLocalData();
  assert.deepEqual(readRecents("A"), []);
});

test("recency never elevates paid actions and leaves the glossary separate", async () => {
  const { recentGroups, rememberCommand, readRecents } = await import("./recent-commands");
  const item = { id: "run-red-team", label: "执行", onSelect: () => {} };
  const groups = [
    { heading: "补充", secondary: true, items: [{ ...item, id: "entry" }] },
    { heading: "命令", items: [item] },
  ];
  rememberCommand("A", item.id);
  assert.deepEqual(readRecents("A"), []);
  assert.deepEqual(recentGroups(groups, ["entry", "run-red-team"]), groups);
});

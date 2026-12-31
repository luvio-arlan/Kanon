import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import {
  createThesis,
  getLatestPriceBar,
  getSecurityByTicker,
  getThesisById,
  registerUser,
} from "@kanon/core/db";
import { closeKanonDb } from "@kanon/core/testing";
import { withSystemDb, withUserDb } from "./db-context";
import { hasBarBasisDrift, runSyncDailyBarsForTicker } from "./on-demand-sync";

const ticker = "XTEST";

async function openAccount(index: number, currentPrice: number) {
  const password = randomUUID();
  const { user } = await withSystemDb("auth_bootstrap", (tx) =>
    registerUser(tx, {
      phone: `+861380000731${index}`,
      password,
      confirmPassword: password,
      seedStarterWorkspace: false,
    }),
  );
  const dossier = await withUserDb(user.id, (tx) =>
    createThesis(tx, { ticker, currentPrice, companyName: "价格隔离", sectorTag: "测试" }, user.id),
  );
  return async () => {
    const stored = await withUserDb(user.id, (tx) => getThesisById(tx, dossier.id, user.id));
    assert.equal(stored?.currentPrice, currentPrice);
    assert.deepEqual(stored?.valuationInput, dossier.valuationInput);
    assert.equal(stored?.updatedAt, dossier.updatedAt);
  };
}

async function syncPrice(close: number, forceFullRebase: boolean) {
  const total = await runSyncDailyBarsForTicker(ticker, {
    forceFullRebase,
    fetchBars: async () => ({
      bars: [
        {
          barDate: "2026-12-30",
          open: close,
          high: close,
          low: close,
          close,
          adjClose: close,
          volume: 12,
          source: "yahoo",
        },
      ],
      splits: [],
      dividends: [],
      dividendAdjusted: true,
    }),
  });
  assert.equal(total, 1);
  const latest = await withSystemDb("on_demand_sync", async (tx) => {
    const sec = await getSecurityByTicker(tx, ticker);
    assert.ok(sec);
    return getLatestPriceBar(tx, sec.id);
  });
  assert.equal(latest?.close, close);
}

test("daily bars and full rebases preserve both owners' model prices for one ticker", async (t) => {
  const dir = await mkdtemp(join(tmpdir(), "kanon-bars-"));
  const original = process.env;
  process.env = {
    ...original,
    DATABASE_URL: "",
    KANON_DATA_DIR: dir,
    KANON_RLS_ENFORCE_LOCAL: "1",
  };
  t.after(async () => {
    await closeKanonDb();
    process.env = original;
    await rm(dir, { recursive: true, force: true });
  });
  const verifyA = await openAccount(1, 420);
  const verifyB = await openAccount(2, 95);
  await syncPrice(150, false);
  await verifyA();
  await verifyB();
  await syncPrice(77, true);
  await verifyA();
  await verifyB();
});
test("a matching first day does not conceal a later adjustment in the overlap", () => {
  const bar = {
    open: 12,
    high: 13,
    low: 12,
    close: 12,
    adjClose: 12,
    volume: 500,
    source: "yahoo",
  } as const;
  const bars = ["2026-12-29", "2026-12-30"].map((barDate) => ({ ...bar, barDate }));
  const seen = new Map(bars.map((point) => [point.barDate, point]));
  assert.equal(hasBarBasisDrift(bars, seen), false);
  const amended = bars.map((point, idx) => (idx ? { ...point, adjClose: 8 } : point));
  assert.equal(hasBarBasisDrift(amended, seen), true);
});

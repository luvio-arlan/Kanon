import assert from "node:assert/strict";
import { createRequire } from "node:module";
import path from "node:path";
import { pathToFileURL } from "node:url";

/**
 * WP5 Strategy Lab: POST/GET /api/lab/backtests + GET /api/lab/backtests/[id].
 * `LABFX` is a synthetic price series written ONLY into the throwaway test database, so the
 * contract never depends on a live market-data provider.
 */
export const LAB_FIXTURE_TICKER = "LABFX";
const FIXTURE_BARS = 320;

const isoDaysAgo = (days) => new Date(Date.now() - days * 86_400_000).toISOString().slice(0, 10);

/** Weekday bars ending today, so the warehouse reads as fresh and the lab never syncs LABFX. */
function fixtureBars() {
  const dates = [];
  const d = new Date();
  while (dates.length < FIXTURE_BARS) {
    if (d.getUTCDay() !== 0 && d.getUTCDay() !== 6) dates.unshift(d.toISOString().slice(0, 10));
    d.setUTCDate(d.getUTCDate() - 1);
  }
  return dates.map((date, i) => [
    date,
    Number((100 * 1.0003 ** i + 8 * Math.sin(i / 17)).toFixed(4)),
  ]);
}

/** Seeds the fixture into an already-migrated PGlite data dir (run before the server starts). */
export async function seedLabFixture(root, dataDir) {
  const coreRequire = createRequire(path.join(root, "packages/core/package.json"));
  const { PGlite } = await import(pathToFileURL(coreRequire.resolve("@electric-sql/pglite")).href);
  const pg = new PGlite(dataDir);
  try {
    await pg.query(
      `INSERT INTO securities (id, ticker, name) VALUES ('sec_labfx', $1, 'LABFX test fixture') ON CONFLICT DO NOTHING`,
      [LAB_FIXTURE_TICKER],
    );
    for (const [barDate, close] of fixtureBars()) {
      await pg.query(
        `INSERT INTO price_bars_daily (security_id, bar_date, open, high, low, close, adj_close, volume, source)
         VALUES ('sec_labfx', $1, $2, $2, $2, $2, $2, NULL, 'fixture') ON CONFLICT DO NOTHING`,
        [barDate, close],
      );
    }
  } finally {
    await pg.close();
  }
}

const CONFIG = {
  ticker: LAB_FIXTURE_TICKER,
  startDate: isoDaysAgo(730),
  endDate: isoDaysAgo(0),
  initialCapital: 100_000,
  commissionBps: 5,
  slippageBps: 5,
  reinvestDividends: true,
  riskFreeRatePct: 2,
  strategy: { kind: "periodic_rebalance", targetWeightPct: 60, everyDays: 21 },
};

async function verifyRejections(post) {
  assert.equal((await post({ config: CONFIG }, "")).status, 401, "WP5: anonymous run rejected");
  const csrf = await post({ config: CONFIG }, undefined, { "Sec-Fetch-Site": "cross-site" });
  assert.equal(csrf.status, 403, "WP5: cross-site run must fail CSRF");
  for (const extra of [{ leverage: 2 }, { margin: true }]) {
    const res = await post({ config: { ...CONFIG, ...extra } });
    assert.equal(res.status, 400, `WP5: config key ${Object.keys(extra)[0]} must be rejected`);
  }
  const shortKey = await post({
    config: { ...CONFIG, strategy: { ...CONFIG.strategy, short: true } },
  });
  assert.equal(shortKey.status, 400, "WP5: strategy-level short key must be rejected");
  const over = await post({
    config: { ...CONFIG, strategy: { ...CONFIG.strategy, targetWeightPct: 150 } },
  });
  assert.equal(over.status, 400, "WP5: weights above 100% must be rejected");
  const band = {
    ...CONFIG,
    strategy: {
      kind: "valuation_band",
      metric: "pe",
      cheap: 12,
      rich: 25,
      maxWeightPct: 100,
      minWeightPct: 0,
    },
  };
  const noFacts = await post({ config: band });
  assert.equal(noFacts.status, 422);
  assert.equal(noFacts.data.code, "NO_FUNDAMENTALS");
  const empty = await post({
    config: { ...CONFIG, startDate: "2015-01-01", endDate: "2015-12-31" },
  });
  assert.equal(empty.status, 422);
  assert.equal(empty.data.code, "NO_PRICE_DATA");
}

export async function verifyLabContracts({ fetchJson, cookieA, cookieB }) {
  const post = (body, cookie = cookieA, headers = {}) =>
    fetchJson(
      "/api/lab/backtests",
      { method: "POST", body: JSON.stringify(body), headers },
      cookie,
    );
  await verifyRejections(post);

  const first = await post({ config: CONFIG });
  assert.equal(first.status, 201, JSON.stringify(first.data).slice(0, 300));
  assert.match(first.data.id, /^bt_/);
  assert.match(first.data.experimentId, /^exp_/);
  assert.equal(first.data.priceSource, "fixture");
  assert.equal(first.data.result.honesty.runTrials, 25);
  assert.equal(first.data.result.honesty.experimentTrials, 25);
  assert.equal(first.data.result.leverageMirror.leverage, 2);
  assert.ok(first.data.result.honesty.pbo.pbo >= 0 && first.data.result.honesty.pbo.pbo <= 1);

  const second = await post({ config: CONFIG, experimentId: first.data.experimentId });
  assert.equal(second.status, 201);
  assert.equal(
    second.data.result.honesty.experimentTrials,
    50,
    "WP5: trials accumulate per experiment",
  );
  const foreignExp = await post({ config: CONFIG, experimentId: first.data.experimentId }, cookieB);
  assert.equal(
    foreignExp.data.result.honesty.experimentTrials,
    25,
    "WP5: experiments are per tenant",
  );

  const own = await fetchJson(`/api/lab/backtests/${first.data.id}`, {}, cookieA);
  assert.equal(own.status, 200);
  assert.deepEqual(own.data.result.metrics, first.data.result.metrics);
  const foreign = await fetchJson(`/api/lab/backtests/${first.data.id}`, {}, cookieB);
  assert.equal(foreign.status, 404, "WP5: another tenant's run must be invisible");

  const listA = await fetchJson("/api/lab/backtests", {}, cookieA);
  assert.equal(listA.status, 200);
  assert.deepEqual(listA.data.runs.map((r) => r.id).sort(), [first.data.id, second.data.id].sort());
  const listB = await fetchJson("/api/lab/backtests", {}, cookieB);
  assert.deepEqual(
    listB.data.runs.map((r) => r.id),
    [foreignExp.data.id],
  );
}

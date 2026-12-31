import { afterAll, beforeAll, expect, it } from "vitest";
import { DEFAULT_WORKSPACE_USER_ID as user } from "../../../contracts/auth-contracts";
import { createMemoryKanonDb, type KanonDb } from "../../client";
import { getStaticSampleDossier } from "../../seeds/sample-dossiers";
import { withTenantContext } from "../security/tenant-context";
import { getSecSnapshotForUser, upsertUserSecOverride } from "./user-sec-overrides-store";

let db: KanonDb;
let close: () => Promise<void>;
beforeAll(async () => {
  ({ db, close } = await createMemoryKanonDb({ enforceRls: true }));
});
afterAll(async () => {
  await close();
});
const sample = getStaticSampleDossier("nvda")?.secSnapshot;
const row = sample?.annuals.at(-1);
if (!sample || !row) throw new Error("missing snapshot");
const edit = {
  ...row,
  localOnly: true as const,
  operatingIncome: 50,
  operatingCashFlow: 110,
  capex: 30,
  freeCashFlow: 80,
  inventory: 42,
};
const base = { ...sample, ticker: "CASHX", annuals: [edit] };
const prior = {
  ...base,
  annuals: [
    {
      fiscalYear: edit.fiscalYear,
      netIncome: 15,
      operatingCashFlow: null,
      capex: null,
      freeCashFlow: 80,
      revenue: 990,
      grossMarginPct: 50,
      grossProfit: 495,
      dilutedEps: 1.32,
    },
  ],
};
const tenant = <T>(work: (tx: KanonDb) => Promise<T>) => withTenantContext(db, user, work);

it("preserves other verified facts across a six-field editor update, including a restricted source", async () => {
  const opened = await tenant((tx) => upsertUserSecOverride(tx, user, base));
  const updated = await tenant((tx) => upsertUserSecOverride(tx, user, prior, opened));
  expect(updated.annuals[0]).toMatchObject({
    localOnly: true,
    netIncome: 15,
    revenue: 990,
    operatingIncome: 50,
    operatingCashFlow: 110,
    capex: 30,
    inventory: 42,
  });
});

it("prevents stale edits and concurrent first saves from replacing newer values", async () => {
  const ticker = "LOCKX";
  const input = { ...base, ticker };
  const opened = await tenant((tx) => upsertUserSecOverride(tx, user, input, null));
  await expect(tenant((tx) => upsertUserSecOverride(tx, user, input, null))).rejects.toMatchObject({
    code: "STALE_MANUAL_SNAPSHOT",
  });
  const updated = await tenant((tx) =>
    upsertUserSecOverride(tx, user, { ...prior, ticker }, opened),
  );
  await expect(
    tenant((tx) => upsertUserSecOverride(tx, user, input, opened)),
  ).rejects.toMatchObject({ code: "STALE_MANUAL_SNAPSHOT" });
  const persisted = await tenant((tx) => getSecSnapshotForUser(tx, ticker, user));
  expect(persisted?.fetchedAt).toBe(updated.fetchedAt);
  expect(persisted?.annuals[0]?.revenue).toBe(990);
});

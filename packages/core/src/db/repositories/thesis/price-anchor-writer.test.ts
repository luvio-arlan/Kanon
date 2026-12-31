import { afterAll, beforeAll, expect, it } from "vitest";
import { DEFAULT_WORKSPACE_USER_ID } from "../../../contracts/auth-contracts";
import { createMemoryKanonDb } from "../../client";
import { createThesis, updateThesisStep } from "../thesis-mutations";
import { getThesisById } from "../thesis-queries";
import { batchUpdatePriceAnchors } from "./thesis-lookups";

const owner = DEFAULT_WORKSPACE_USER_ID;
let mem: Awaited<ReturnType<typeof createMemoryKanonDb>>;
const observed = [
  { label: "2026-01", price: 90 },
  { label: "2026-02", price: 95 },
];
const create = (ticker: string) =>
  createThesis(
    mem.db,
    {
      ticker,
      companyName: ticker,
      sectorTag: "研究",
      currentPrice: 100,
      priceHistory: observed,
    },
    owner,
  );

beforeAll(async () => {
  mem = await createMemoryKanonDb();
});
afterAll(() => mem.close());

it("does not relabel historical observations or re-date the price on a scenario-only change", async () => {
  const dossier = await create("PNTA");
  expect(dossier.referencePriceSetAt).toBeTruthy();
  const saved = await updateThesisStep(
    mem.db,
    dossier.id,
    {
      step: "valuation",
      valuationInput: { ...dossier.valuationInput, horizonYears: 4 },
    },
    owner,
  );
  expect(saved?.referencePriceSetAt).toBe(dossier.referencePriceSetAt);
  expect(saved?.priceHistory).toEqual(observed);
  const manual = await updateThesisStep(
    mem.db,
    dossier.id,
    {
      step: "price_anchor",
      currentPrice: 117,
    },
    owner,
  );
  expect(manual?.currentPrice).toBe(117);
  expect(manual?.referencePriceSetAt).toBe(manual?.updatedAt);
  expect(manual?.priceHistory).toEqual(observed);
  const changed = await updateThesisStep(
    mem.db,
    dossier.id,
    {
      step: "valuation",
      valuationInput: { ...dossier.valuationInput, currentPrice: 135 },
    },
    owner,
  );
  expect(changed?.referencePriceSetAt).toBe(changed?.updatedAt);
  expect(changed?.priceHistory).toEqual(observed);
});

it("skips a stale revision during batch calibration while preserving unrelated observations", async () => {
  const a = await create("PNTB");
  const b = await create("PNTC");
  await updateThesisStep(mem.db, a.id, { step: "price_anchor", currentPrice: 142 }, owner);
  const applied = await batchUpdatePriceAnchors(
    mem.db,
    owner,
    [a, b].map((dossier) => ({
      thesisId: dossier.id,
      currentPrice: 110,
      label: "收盘",
      expectedUpdatedAt: dossier.updatedAt,
    })),
  );
  expect([...applied.keys()]).toEqual([b.id]);
  const retained = await getThesisById(mem.db, a.id, owner);
  expect(retained?.currentPrice).toBe(142);
  expect(applied.get(b.id)?.currentPrice).toBe(110);
  expect(applied.get(b.id)?.referencePriceSetAt).toBe(applied.get(b.id)?.updatedAt);
  expect(applied.get(b.id)?.priceHistory).toEqual(observed);
});

import type { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, expect, it } from "vitest";
import { ThesisArchiveImportRequestSchema } from "../../../contracts/api-contracts";
import { DEFAULT_WORKSPACE_USER_ID } from "../../../contracts/auth-contracts";
import type { ThesisDetail } from "../../../schemas/research";
import { createMemoryKanonDb, type KanonDb } from "../../client";
import { KANON_MIGRATIONS } from "../../migrations";
import { quarterlyReviewsTable } from "../../schema";
import { importThesisArchive } from "../archive-importer";
import {
  createQuarterlyReview,
  listQuarterlyReviews,
  listQuarterlyReviewsByThesisIds,
} from "../review-and-agent-store";
import { createThesis, updateThesisStepChecked } from "../thesis-mutations";

const USER = DEFAULT_WORKSPACE_USER_ID;
let db: KanonDb;
let pglite: PGlite;
let close: () => Promise<void>;
let thesis: ThesisDetail;

async function saveReview(quarterLabel: string) {
  const [first] = thesis.hypotheses;
  if (!first) throw new Error("Missing starter hypothesis");
  const saved = await createQuarterlyReview(
    db,
    thesis.id,
    {
      quarterLabel,
      summary: "毛利率维持高位，订单能见度延长",
      hypothesisVerdicts: [
        { hypothesisId: first.id, title: first.title, verdict: "unchanged", evidence: "订单不变" },
      ],
      applyStatusUpdates: false,
    },
    USER,
  );
  if (!saved) throw new Error("Review was not saved");
  return saved.review;
}

async function targetsByQuarter() {
  const reviews = await listQuarterlyReviews(db, thesis.id);
  return Object.fromEntries(reviews.map((r) => [r.quarterLabel, r.baseTargetAtReview]));
}

beforeAll(async () => {
  const memory = await createMemoryKanonDb();
  ({ db, pglite, close } = memory);
  thesis = await createThesis(
    db,
    { ticker: "ASML", companyName: "阿斯麦", sectorTag: "光刻机", currentPrice: 134.42 },
    USER,
  );
});
afterAll(() => close());

it("saves no target for a review written before the scenarios are set", async () => {
  expect((await saveReview("FY26 Q1")).baseTargetAtReview).toBeNull();
  expect(await targetsByQuarter()).toEqual({ "FY26 Q1": null });
  const [review] = await listQuarterlyReviewsByThesisIds(db, [thesis.id]);
  expect(review?.baseTargetAtReview).toBeNull();
});

it("saves the researcher's target once the scenarios are set", async () => {
  await updateThesisStepChecked(
    db,
    thesis.id,
    {
      step: "valuation",
      valuationInput: {
        currentPrice: 134.42,
        horizonYears: 3,
        bear: { eps: 5, peMultiple: 18, probability: 0.25 },
        base: { eps: 8, peMultiple: 25, probability: 0.5 },
        bull: { eps: 10, peMultiple: 28, probability: 0.25 },
      },
    },
    USER,
  );
  expect((await saveReview("FY26 Q2")).baseTargetAtReview).toBe(200);
});

it("clears placeholder targets saved by earlier versions and keeps real ones", async () => {
  await db.update(quarterlyReviewsTable).set({ baseTargetAtReview: 134.4 });
  await pglite.exec(`
    UPDATE thesis_revisions SET snapshot_json = snapshot_json
      || '{"bearTarget": 134.4, "baseTarget": 134.4, "bullTarget": 134.4}'::jsonb
      WHERE step = 'quarterly_review' AND summary LIKE '%FY26 Q1%';
    UPDATE quarterly_reviews SET base_target_at_review = 200 WHERE quarter_label = 'FY26 Q2';
  `);
  const migration = KANON_MIGRATIONS.find((m) => m.id === "0059_review_target_nullable");
  expect(migration).toBeDefined();
  await pglite.exec(migration?.sql ?? "");
  expect(await targetsByQuarter()).toEqual({ "FY26 Q1": null, "FY26 Q2": 200 });
});

it("restores a review without a target from an archive", async () => {
  const quarterlyReviews = await listQuarterlyReviews(db, thesis.id);
  const request = ThesisArchiveImportRequestSchema.parse({
    archive: { thesis, quarterlyReviews },
    mode: "overwrite",
  });
  await importThesisArchive(db, request, USER);
  expect(await targetsByQuarter()).toEqual({ "FY26 Q1": null, "FY26 Q2": 200 });
});

it("drops the placeholder target from an archive exported by an earlier version", async () => {
  const saved = await listQuarterlyReviews(db, thesis.id);
  const placeholder = thesis.valuation.base.targetPrice;
  const quarterlyReviews = saved.map((r) => ({
    ...r,
    baseTargetAtReview: r.quarterLabel === "FY26 Q1" ? placeholder : 200,
  }));
  await importThesisArchive(db, { archive: { thesis, quarterlyReviews }, mode: "overwrite" }, USER);
  expect(await targetsByQuarter()).toEqual({ "FY26 Q1": null, "FY26 Q2": 200 });
});

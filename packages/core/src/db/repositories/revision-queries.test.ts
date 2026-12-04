import { expect, it } from "vitest";
import { createMemoryKanonDb } from "../client";
import { thesisRevisionsTable } from "../schema";
import { getThesisRevisionAsOf, getThesisRevisionsByIds } from "./revision-queries";

it("includes the last UTC millisecond and scopes both revision lookups to the thesis", async () => {
  const { db, close } = await createMemoryKanonDb();
  try {
    const row = {
      thesisId: "thesis-mu",
      step: "valuation" as const,
      summary: "historical",
      currentPrice: 10,
      baseTargetPrice: 12,
      createdAt: new Date("2001-12-31T23:59:59.999Z"),
    };
    await db.insert(thesisRevisionsTable).values([
      { ...row, id: "included" },
      { ...row, id: "next-day", createdAt: new Date("2002-01-01T00:00:00Z") },
      { ...row, id: "other-thesis", thesisId: "thesis-nvda" },
    ]);
    expect(await getThesisRevisionAsOf(db, row.thesisId, "2001-12-30")).toBeNull();
    expect(await getThesisRevisionAsOf(db, row.thesisId, "2001-12-31")).toMatchObject({
      id: "included",
      snapshot: null,
    });
    const found = await getThesisRevisionsByIds(db, row.thesisId, ["included", "other-thesis"]);
    expect(found.map((revision) => revision.id)).toEqual(["included"]);
  } finally {
    await close();
  }
});

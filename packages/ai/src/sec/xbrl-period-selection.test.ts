import { describe, expect, it } from "vitest";
import { extractAnnualHistory } from "./edgar-annuals";
import { fetchSecEdgarWithPitFacts } from "./edgar-client";
import { extractQuarterlyHistory } from "./edgar-quarterlies";

const annual = { form: "10-K", fy: 2025, start: "2025-01-01", end: "2025-12-31", val: 100 };
const first = { ...annual, form: "10-Q", end: "2025-03-31", val: 10 };
const half = { ...first, end: "2025-06-30", val: 30 };
const nine = { ...first, end: "2025-09-30", val: 60 };

function fetchSnapshot(payload: Record<string, unknown>) {
  return fetchSecEdgarWithPitFacts("AAPL", async (url) =>
    Response.json(
      String(url).includes("companyfacts")
        ? { cik: 320193, ...payload }
        : { cik: "0000320193", name: "Example" },
    ),
  );
}

describe("SEC period selection", () => {
  it.each(["10-K", "20-F", "40-F"])(
    "uses the latest dated %s amendment regardless of input order",
    (form) => {
      const USD = [
        { ...annual, form: `${form}/A`, filed: "2026-03-01", val: 105 },
        { ...annual, form, filed: "2026-02-01" },
      ];
      expect(
        extractAnnualHistory({ "us-gaap": { Revenues: { units: { USD } } } })[0]?.revenue,
      ).toBe(105);
    },
  );

  it("keeps amended standalone quarters and never subtracts EPS ratios", () => {
    const amended = { ...first, form: "10-Q/A", filed: "2025-05-15", val: 12 };
    const USD = [{ ...first, filed: "2025-05-01" }, amended, half, nine, annual];
    const q3 = { ...nine, start: "2025-07-01", val: 3 };
    const facts = {
      "us-gaap": {
        Revenues: { units: { USD } },
        EarningsPerShareDiluted: { units: { "USD/shares": [first, half, nine, q3, annual] } },
      },
    };
    const quarters = extractQuarterlyHistory(facts, undefined, extractAnnualHistory(facts));
    expect(quarters.map((q) => q.revenue)).toEqual([12, 18, 30, 40]);
    expect(quarters.map((q) => q.dilutedEps)).toEqual([10, null, 3, null]);
  });

  it("does not subtract unrelated fiscal periods sharing adjacent calendar labels", () => {
    const USD = [{ ...first, start: "2024-12-12" }, half, { ...nine, start: "2025-01-15" }];
    const quarters = extractQuarterlyHistory({ "us-gaap": { Revenues: { units: { USD } } } });
    expect(quarters.map((q) => q.revenue)).toEqual([10]);
  });

  it("keeps DEI shares through live response validation", async () => {
    const shares = [{ form: "10-K", fy: 2025, end: "2026-01-15", val: 1234 }];
    const result = await fetchSnapshot({
      facts: {
        "us-gaap": { Revenues: { units: { USD: [annual] } } },
        dei: { EntityCommonStockSharesOutstanding: { units: { shares } } },
      },
    });
    expect(result.ok && result.data.annuals?.[0]?.sharesOutstanding).toBe(1234);
  });

  it("does not replace the snapshot with an empty success on an invalid payload", async () => {
    expect(await fetchSnapshot({ facts: { "us-gaap": [] } })).toMatchObject({
      ok: false,
      errorKind: "transient",
    });
  });
});

it("preserves stand-alone cash flow, prevents cross-date joins and flags differences from YTD", () => {
  const facts = {
    "us-gaap": {
      Revenues: { units: { USD: [first, half] } },
      NetCashProvidedByUsedInOperatingActivities: { units: { USD: [first, { ...half, val: 60 }] } },
      PaymentsToAcquirePropertyPlantAndEquipment: {
        units: {
          USD: [
            { ...first, val: 3 },
            { ...half, val: 8 },
          ],
        },
      },
      NetIncomeLoss: { units: { USD: [{ ...first, end: "2025-03-02", val: 999 }] } },
    },
  };
  const [q1, q2] = extractQuarterlyHistory(facts);
  expect(q1).toMatchObject({ netIncome: null, operatingCashFlow: 10, capex: 3, freeCashFlow: 7 });
  expect(q2).toMatchObject({ operatingCashFlow: 50, capex: 5, freeCashFlow: 45 });
  expect(q2?.derivedMetrics).toContain("operatingCashFlow");
});

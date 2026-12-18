import { describe, expect, it } from "vitest";
import { fetchDailyPriceBars } from "../market/daily-bars";
import { extractRecentFilings } from "./edgar-annuals";
import { classifyForm8kItems, parseForm8kItemCodes } from "./form8k-parser";
import { SecCompanyFactsSchema, SecSubmissionsSchema } from "./xbrl-period-utils";

describe("Form 8-K red-flag parser & daily bars fetcher (W1.3 & W1.6)", () => {
  it("parses and prioritizes Item 4.02/4.01/5.02/2.02 alerts", () => {
    const codes = parseForm8kItemCodes(["Item 2.02", "Item 5.02, Item 4.02"]);
    expect(codes).toEqual(["2.02", "5.02", "4.02"]);
    const alerts = classifyForm8kItems(codes);
    expect(alerts[0]?.itemCode).toBe("4.02");
    expect(alerts[0]?.severity).toBe("critical");
    expect(alerts[1]?.itemCode).toBe("5.02");
    expect(alerts[1]?.severity).toBe("warn");
    expect(alerts[2]?.itemCode).toBe("2.02");
  });

  it("parses Polygon daily adjusted OHLCV bars cleanly without fabricating on failure", async () => {
    const okFetch = (async () =>
      new Response(
        JSON.stringify({
          results: [
            { t: Date.UTC(2025, 0, 2), o: 100, h: 105, l: 99, c: 104, v: 1_500_000 },
            { t: Date.UTC(2025, 0, 3), o: 104, h: 108, l: 103, c: 107, v: 1_800_000 },
          ],
        }),
        { status: 200 },
      )) as unknown as typeof fetch;

    const bars = await fetchDailyPriceBars({
      ticker: "MSFT",
      creds: { provider: "polygon", apiKey: "test-key" },
      fetchImpl: okFetch,
    });
    expect(bars).toHaveLength(2);
    expect(bars[0]?.barDate).toBe("2025-01-02");
    expect(bars[1]?.adjClose).toBe(107);
    expect(bars[0]?.source).toBe("polygon");

    const failFetch = (async () => new Response("err", { status: 503 })) as unknown as typeof fetch;
    const empty = await fetchDailyPriceBars({ ticker: "MSFT", fetchImpl: failFetch });
    expect(empty).toEqual([]);
  });

  it("preserves SEC submissions recent.items on 8-K filings when primaryDocDescription omits item codes", () => {
    const parsed = SecSubmissionsSchema.parse({
      filings: {
        recent: {
          form: ["8-K"],
          filingDate: ["2026-11-20"],
          reportDate: ["2026-11-20"],
          accessionNumber: ["0001045810-26-000123"],
          primaryDocument: ["nvda-8k.htm"],
          primaryDocDescription: ["FORM 8-K"],
          items: [["2.02", "4.02"]],
        },
      },
    });
    const filings = extractRecentFilings("0001045810", parsed);
    expect(filings[0]?.items).toEqual(["2.02", "4.02"]);
    expect(classifyForm8kItems(filings[0]?.items ?? [])[0]?.severity).toBe("critical");
  });

  it("accepts the live SEC shape where recent.items is a comma-separated string per filing", () => {
    const parsed = SecSubmissionsSchema.parse({
      name: "NVIDIA CORP",
      filings: {
        recent: {
          form: ["4", "8-K"],
          filingDate: ["2026-12-16", "2026-11-19"],
          reportDate: ["2026-12-14", "2026-11-19"],
          accessionNumber: ["0001696841-26-000022", "0001045810-26-000123"],
          primaryDocument: ["wk-form4.xml", "nvda-8k.htm"],
          primaryDocDescription: ["FORM 4", "FORM 8-K"],
          items: ["", "2.02,9.01"],
          size: [10574, 33012],
          isXBRLNumeric: [0, null],
        },
      },
    });
    const eightK = extractRecentFilings("0001045810", parsed).find((f) => f.form === "8-K");
    expect(eightK?.items).toEqual(["2.02", "9.01"]);
  });

  it("treats null XBRL period fields as missing instead of rejecting the company", () => {
    const parsed = SecCompanyFactsSchema.parse({
      facts: {
        "us-gaap": {
          NetIncomeLoss: {
            units: {
              USD: [{ accn: "a", val: 1, fy: null, fp: null, form: "10-K", end: "2025-01-26" }],
            },
          },
        },
      },
    });
    const unit = parsed.facts["us-gaap"]?.NetIncomeLoss?.units?.USD?.[0];
    expect(unit?.fy).toBeUndefined();
    expect(unit?.val).toBe(1);
  });

  it("keeps the filing index when an optional field changes shape", () => {
    const parsed = SecSubmissionsSchema.safeParse({
      filings: { recent: { form: ["10-K"], filingDate: ["2026-02-25"], items: { odd: true } } },
    });
    expect(parsed.success).toBe(true);
  });
});

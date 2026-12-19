import { expect, it } from "vitest";
import { planBilingualQuery } from "./query-plan";

it.each(["Q2 FY2025", "2025财年第二季度", "2025Q2", "FY25 Q2", "2025 年二季度"])(
  "keeps %s distinct from full-year facts",
  (period) => {
    expect(planBilingualQuery(`${period} 毛利率`).periods).toEqual([
      { fiscalYear: 2025, fiscalPeriod: "Q2" },
    ]);
  },
);
it("keeps both periods when a quarter and full year are explicitly compared", () => {
  expect(planBilingualQuery("Q2 FY2025 vs FY2025").periods).toEqual([
    { fiscalYear: 2025, fiscalPeriod: "Q2" },
    { fiscalYear: 2025, fiscalPeriod: "FY" },
  ]);
});

it.each(["FY25 营收能否达到 2000 亿", "2025年库存 2024 万元", "FY2025 revenue of $2050 million"])(
  "does not treat amounts as additional fiscal periods in %s",
  (question) => {
    expect(planBilingualQuery(question).periods).toEqual([
      { fiscalYear: 2025, fiscalPeriod: "FY" },
    ]);
  },
);

import { describe, expect, it } from "vitest";
import {
  fiscalYearForDate,
  inferFiscalYearEndMonth,
  lastCompletedFiscalYear,
} from "./fiscal-calendar";

describe("fiscal calendar defaults", () => {
  const march2026 = new Date(2026, 2, 15);

  it("keeps calendar-year companies on the previous calendar year", () => {
    expect(lastCompletedFiscalYear(march2026)).toBe(2025);
  });

  it("follows a January fiscal year end such as NVDA", () => {
    const fyEnd = inferFiscalYearEndMonth([
      { fiscalYear: "FY2025", periodEndDate: "2025-01-26" },
      { fiscalYear: "FY2024", periodEndDate: "2024-01-28" },
    ]);
    expect(fyEnd).toBe(1);
    expect(fiscalYearForDate(march2026, fyEnd)).toBe(2027);
    expect(lastCompletedFiscalYear(march2026, fyEnd)).toBe(2026);
  });

  it("falls back to December when no period end is known", () => {
    expect(inferFiscalYearEndMonth([{ fiscalYear: "FY2024" }])).toBe(12);
  });
});

import { describe, expect, it } from "vitest";
import { resolveClientAsOfDate } from "./workflow-contracts";

describe("resolveClientAsOfDate", () => {
  const beijingMorning = new Date("2026-03-10T23:30:00Z");

  it("uses the user's local day when UTC is still on the previous day", () => {
    expect(resolveClientAsOfDate("2026-03-11", beijingMorning)).toBe("2026-03-11");
  });

  it("falls back to the UTC day for missing, malformed or far-off dates", () => {
    expect(resolveClientAsOfDate(null, beijingMorning)).toBe("2026-03-10");
    expect(resolveClientAsOfDate("11/03/2026", beijingMorning)).toBe("2026-03-10");
    expect(resolveClientAsOfDate("2026-03-20", beijingMorning)).toBe("2026-03-10");
  });
});

import { describe, expect, it } from "vitest";
import { usEquitySession, usTradingDay } from "./us-equity-calendar";

const NYSE_CLOSED = [
  "2024-01-01",
  "2024-01-15",
  "2024-02-19",
  "2024-03-29",
  "2024-05-27",
  "2024-06-19",
  "2024-07-04",
  "2024-09-02",
  "2024-11-28",
  "2024-12-25",
  "2025-01-01",
  "2025-01-09",
  "2025-01-20",
  "2025-02-17",
  "2025-04-18",
  "2025-05-26",
  "2025-06-19",
  "2025-07-04",
  "2025-09-01",
  "2025-11-27",
  "2025-12-25",
  "2026-01-01",
  "2026-01-19",
  "2026-02-16",
  "2026-04-03",
  "2026-05-25",
  "2026-06-19",
  "2026-07-03",
  "2026-09-07",
  "2026-11-26",
  "2026-12-25",
  "2027-01-01",
  "2027-03-26",
  "2027-06-18",
  "2027-07-05",
  "2027-12-24",
];
const NYSE_HALF = [
  "2024-07-03",
  "2024-11-29",
  "2024-12-24",
  "2025-07-03",
  "2025-11-28",
  "2025-12-24",
  "2026-11-27",
  "2026-12-24",
];

describe("US equity calendar", () => {
  it("matches the published NYSE closures and early closes", () => {
    for (const date of NYSE_CLOSED)
      expect(usTradingDay(date), date).toMatchObject({
        kind: "closed",
        holiday: expect.any(String),
      });
    for (const date of NYSE_HALF)
      expect(usTradingDay(date), date).toEqual({ kind: "half", holiday: null });
  });

  it("has exactly the expected number of weekday closures per year", () => {
    const closures = (year: number) => {
      let count = 0;
      for (let ms = Date.UTC(year, 0, 1); ms < Date.UTC(year + 1, 0, 1); ms += 86_400_000) {
        if (usTradingDay(new Date(ms).toISOString().slice(0, 10)).holiday) count += 1;
      }
      return count;
    };
    expect([closures(2024), closures(2025), closures(2026)]).toEqual([10, 11, 10]);
  });

  it("does not observe a Saturday New Year on the previous Friday", () => {
    expect(usTradingDay("2021-12-31").kind).toBe("full");
  });

  it("reads the New York clock across daylight saving and early closes", () => {
    const at = (value: string) => usEquitySession(new Date(value)).session;
    expect(at("2026-07-06T14:00:00Z")).toBe("REGULAR");
    expect(at("2026-01-06T14:00:00Z")).toBe("PRE");
    expect(at("2026-01-06T21:30:00Z")).toBe("POST");
    expect(at("2026-11-27T18:30:00Z")).toBe("POST");
    expect(at("2026-11-27T22:30:00Z")).toBe("CLOSED");
    expect(at("2026-12-25T16:00:00Z")).toBe("CLOSED");
    expect(at("2026-12-26T16:00:00Z")).toBe("CLOSED");
  });
});

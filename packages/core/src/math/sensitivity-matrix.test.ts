import { describe, expect, it } from "vitest";
import { calculateSensitivityMatrix } from "./sensitivity-matrix";

describe("degenerate scenarios", () => {
  it("keeps axis steps strictly increasing when bear = base = bull", () => {
    const m = calculateSensitivityMatrix({
      currentPrice: 130.87,
      horizonYears: 3,
      bearEps: 4.42,
      baseEps: 4.42,
      bullEps: 4.42,
      bearPe: 29.6,
      basePe: 29.6,
      bullPe: 29.6,
    });
    for (const steps of [m.epsSteps, m.peSteps]) {
      expect(new Set(steps).size).toBe(steps.length);
    }
  });
});

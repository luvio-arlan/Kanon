import { describe, expect, it } from "vitest";
import { draftStarterHypotheses } from "./draft-starter-hypotheses";

describe("draftStarterHypotheses", () => {
  it("returns null (template fallback) when no model credentials resolve", async () => {
    const saved = { ...process.env };
    for (const k of ["GEMINI_API_KEY", "ANTHROPIC_API_KEY", "OPENAI_API_KEY"])
      delete process.env[k];
    try {
      expect(
        await draftStarterHypotheses({ ticker: "MU", companyName: "Micron", sectorTag: "半导体" }),
      ).toBeNull();
    } finally {
      process.env = saved;
    }
  });

  it("returns null instead of throwing on an unreachable provider", async () => {
    const out = await draftStarterHypotheses({
      ticker: "MU",
      companyName: "Micron",
      sectorTag: "半导体",
      byok: { provider: "openai_compatible", apiKey: "x", baseUrl: "https://127.0.0.1:1/v1" },
    });
    expect(out).toBeNull();
  });
});

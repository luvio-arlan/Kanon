import { describe, expect, it } from "vitest";
import { getStaticSampleDossier, SAMPLE_DOSSIER_SLUGS } from "./sample-dossiers";

function sample(slug: string) {
  const dossier = getStaticSampleDossier(slug);
  if (!dossier) throw new Error(`Missing sample ${slug}`);
  return dossier;
}

describe("public sample dossiers", () => {
  it("serves NVDA and MU as static snapshots with filed annual facts", () => {
    expect(SAMPLE_DOSSIER_SLUGS).toEqual(["nvda", "mu"]);
    expect(getStaticSampleDossier("nonexistent")).toBeNull();
    for (const slug of SAMPLE_DOSSIER_SLUGS) {
      expect(sample(slug).asOfDate).toBe("2026-12-24");
      expect(sample(slug).secSnapshot?.annuals).toHaveLength(4);
    }
    expect(sample("nvda").secSnapshot?.annuals.at(-1)?.revenue).toBe(215_938_000_000);
    expect(sample("mu").secSnapshot?.annuals.at(-1)?.revenue).toBe(133_188_000_000);
  });

  it.each(SAMPLE_DOSSIER_SLUGS)("derives every %s scenario EPS from its stated drivers", (slug) => {
    const { brief, thesis } = sample(slug);
    const { taxRatePct, dilutedSharesB } = brief.drivers;
    for (const key of ["bear", "base", "bull"] as const) {
      const { revenueB, operatingMarginPct } = brief.drivers[key];
      const profit = revenueB * (operatingMarginPct / 100) * (1 - taxRatePct / 100);
      const eps = profit / dilutedSharesB;
      expect(Math.abs(eps / thesis.valuation[key].eps - 1)).toBeLessThan(0.015);
    }
  });

  it.each(SAMPLE_DOSSIER_SLUGS)("matches the %s run rate to its latest filed quarter", (slug) => {
    const { brief, secSnapshot } = sample(slug);
    const latest = secSnapshot?.quarterlies.at(-1);
    const revenue = latest?.revenue ?? 0;
    expect(Math.round((revenue * 4) / 1e9)).toBe(brief.runRate.revenueB);
    expect(Math.round(((latest?.operatingIncome ?? 0) / revenue) * 100)).toBe(
      brief.runRate.operatingMarginPct,
    );
  });

  it("links every cited number to an SEC filing", () => {
    for (const slug of SAMPLE_DOSSIER_SLUGS) {
      for (const point of sample(slug).brief.points) {
        expect(point.source.url).toMatch(/^https:\/\/www\.sec\.gov\/Archives\/edgar\/data\//);
      }
    }
  });

  it("states ratios that follow from the filed figures", () => {
    const nvda = sample("nvda");
    const quarter = nvda.secSnapshot?.quarterlies.at(-1);
    const weekly = (quarter?.revenue ?? 0) / 13;
    const guidedWeekly = (nvda.brief.outlook.revenueB * 1e9) / 14;
    expect(Math.round((guidedWeekly / weekly - 1) * 100)).toBe(4);
    const annualCost = ((quarter?.revenue ?? 0) - (quarter?.grossProfit ?? 0)) * 4;
    expect((390e9 / annualCost).toFixed(1)).toBe("3.3");
    expect(nvda.trailingEps).toBe(9.31);
    expect(sample("mu").trailingEps).toBe(110.8);
  });

  it("ties each cross-check to a hypothesis in the same dossier", () => {
    for (const slug of SAMPLE_DOSSIER_SLUGS) {
      const { crossChecks, hypotheses } = sample(slug).thesis;
      const ids = hypotheses.map((h) => h.id);
      expect(crossChecks.every((c) => c.hypothesisId && ids.includes(c.hypothesisId))).toBe(true);
    }
  });
});

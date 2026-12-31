import {
  type CrossCheck,
  calculateResearchReadiness,
  getStaticSampleDossier,
  type ThesisDetail,
} from "@kanon/core";
import { expect, it } from "vitest";
import {
  buildGroundedEarningsDigest,
  buildGroundedInvestmentMemo,
  buildGroundedRedTeam,
  verifiedQuotes,
} from "../copilot/grounded-fallback";
import { computeIcExpectations } from "./deterministic-tools";
import { searchFilingExcerpts } from "./filing-search-tool";
import { buildFullDossierContext, buildLocalSynthesis } from "./ic-context-packets";
import { runSupplyChainPeerTool } from "./market-catalyst-tools";

const sample = getStaticSampleDossier("mu");
const original = sample?.thesis;
const second = original?.hypotheses[1];
const peer = original?.crossChecks[0];
if (!original || !second || !peer) throw new Error("Missing sample dossier");
const conflict: CrossCheck = {
  ...peer,
  alignment: "divergent",
  hypothesisId: second.id,
  sourceAnchor: "FY2025 Q4 ¶19",
  statement: "Customer inventories rose.",
  takeaway: "库存与订单背离",
};
const thesis: ThesisDetail = {
  ...original,
  hypotheses: original.hypotheses.map((h) => ({
    ...h,
    status: "validated",
    note: "仅供研究的笔记",
  })),
  crossChecks: [
    ...Array.from(
      { length: 7 },
      (_, i): CrossCheck => ({ ...peer, id: `p${i}`, alignment: "pending", hypothesisId: null }),
    ),
    conflict,
  ],
};

it("keeps a late contradiction linked to the same hypothesis throughout the review", () => {
  const dossier = buildFullDossierContext({ thesis, secSnapshot: null });
  expect(dossier).toContain(conflict.statement);
  expect(dossier).toMatch(/H2[^\n]*FY2025 Q4 ¶19/);
  expect(buildLocalSynthesis(thesis, []).bearCritique).toContain(conflict.sourceAnchor);
  expect(buildGroundedRedTeam(thesis, null).challenges[0]?.question).toContain(second.title);
  expect(buildGroundedInvestmentMemo(thesis, null).nextQuarterChecklist[0]).toContain(
    second.metricLabel,
  );
});

it("surfaces a single conflicting record and never guesses a target", () => {
  const review = (check: CrossCheck) =>
    runSupplyChainPeerTool({ thesis: { ...thesis, crossChecks: [check] } });
  expect(review(conflict).proposal?.meta).toMatchObject({
    hypothesisId: second.id,
    hypothesisIndex: 1,
  });
  for (const hypothesisId of [null, "removed"])
    expect(review({ ...conflict, hypothesisId }).proposal).toBeUndefined();
  expect(
    runSupplyChainPeerTool({
      thesis: {
        ...thesis,
        hypotheses: thesis.hypotheses.map((h) => ({ ...h, status: "invalidated" })),
      },
    }).proposal,
  ).toBeUndefined();
});

it("does not count a queue of pending checks as confirmation or completed research", () => {
  const pending = { ...thesis, crossChecks: thesis.crossChecks.slice(0, -1) };
  expect(buildFullDossierContext({ thesis: pending, secSnapshot: null })).not.toContain(
    peer.statement,
  );
  expect(runSupplyChainPeerTool({ thesis: pending }).finding).toContain("待核验");
  expect(calculateResearchReadiness(pending).steps[2].complete).toBe(false);
  expect(calculateResearchReadiness(thesis).steps[2].complete).toBe(true);
});

it("quotes only supplied text, distinguishes capex from greetings and abstains without a source", () => {
  const capex = "Capital expenditures will decline next year.";
  const digest = buildGroundedEarningsDigest(
    thesis,
    null,
    `Welcome everyone to the call.\nThanks for joining us today.\n\n${capex}`,
  );
  expect(digest.capexSignals.join()).toContain(capex);
  expect(digest.quotesWithAnchors).toContainEqual(
    expect.objectContaining({ summary: capex, sourceAnchor: expect.stringContaining("4") }),
  );
  expect(buildGroundedEarningsDigest(thesis, null).quotesWithAnchors).toEqual([]);
});

it("drops fabricated model quotes and derives locations from the supplied lines", () => {
  const quote = { topic: "需求", summary: "Demand declined.", sourceAnchor: "Invented 10-K" };
  expect(
    verifiedQuotes(
      [quote, { ...quote, summary: "Demand increased." }],
      "Welcome.\r\nDemand declined.",
    ),
  ).toEqual([{ ...quote, sourceAnchor: "粘贴原文 · 第 2 行" }]);
  expect(verifiedQuotes([quote])).toEqual([]);
});

it("keeps a short bilingual counterexample when repeated excerpts would consume the budget", () => {
  const text = "Gross margin increased on stronger product mix.";
  const hits = searchFilingExcerpts({
    query: "毛利率",
    sourceText: [text, text, text, "毛利率下滑至35%。"].join("\n"),
    limit: 2,
  });
  expect(new Set(hits.map((h) => h.text))).toEqual(new Set([text, "毛利率下滑至35%。"]));
});

it("compares implied EPS growth only with EPS on the reported window", () => {
  const first = {
    fiscalYear: "FY2022",
    revenue: 100,
    grossProfit: 40,
    grossMarginPct: 40,
    netIncome: 10,
    operatingCashFlow: 15,
    capex: 3,
    freeCashFlow: 12,
    dilutedEps: 4,
  };
  const last = { ...first, fiscalYear: "FY2024", revenue: 144, dilutedEps: 1 };
  const hk = computeIcExpectations({ ...thesis, ticker: "9988.HK" }, { annuals: [first, last] });
  expect(hk.rdcf).toBeNull();
  expect(hk.rdcfGap).toContain("HKD");
  expect(hk.exp.impliedEpsCagrPct).toBeNull();
  expect(computeIcExpectations(thesis, { annuals: [first, last] }).rdcf?.historicalCagrPct).toBe(
    -50,
  );
  expect(
    computeIcExpectations(thesis, { annuals: [{ ...first, dilutedEps: -1 }, last] }).rdcf
      ?.historicalCagrPct,
  ).toBeNull();
});

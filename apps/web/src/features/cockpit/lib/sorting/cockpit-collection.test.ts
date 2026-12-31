import assert from "node:assert/strict";
import test from "node:test";
import type { ThesisDetail } from "@kanon/core";
import { buildCockpitViewSearch, parseCockpitViewState } from "../cockpit-view-params";
import { matchesQuery, sortTheses, stepSelectedId } from "./cockpit-collection";

function thesis(
  id: string,
  over: { ticker?: string; rr?: number | null; base?: number; price?: number; note?: string },
): ThesisDetail {
  return {
    id,
    ticker: over.ticker ?? id.toUpperCase(),
    companyName: `${id} Inc`,
    sectorTag: "半导体",
    indexLabel: "1",
    status: "active",
    businessFilter: { notes: "", consensusView: "", variantPerception: "", keyDebate: "" },
    hypotheses: [
      { title: over.note ?? "数据中心", metricLabel: "营收", note: "", status: "watching" },
    ],
    valuation: {
      riskRewardRatio: over.rr === undefined ? 1 : over.rr,
      currentPrice: over.price ?? 100,
      expectedTargetPrice: over.base ?? 150,
      horizonYears: 3,
      bear: { targetPrice: over.rr === null ? 110 : 60 },
      bull: { targetPrice: 260 },
      base: { targetPrice: over.base ?? 150, peMultiple: 20, eps: 7.5, cagrPct: 10 },
      convictionZone: "balanced",
    },
  } as unknown as ThesisDetail;
}

test("a real 120x sorts first and odds without a downside sort last", () => {
  const sorted = sortTheses(
    [
      thesis("a", { rr: 2 }),
      thesis("b", { rr: 120 }),
      thesis("c", { rr: null }),
      thesis("d", { rr: 0 }),
    ],
    "odds",
  );
  assert.deepEqual(
    sorted.map((t) => t.id),
    ["b", "a", "d", "c"],
  );
});

test("margin sort puts theses without a valid target last instead of at 0%", () => {
  const sorted = sortTheses(
    [thesis("neg", { base: 80 }), thesis("none", { base: 0 }), thesis("pos", { base: 200 })],
    "margin",
  );
  assert.deepEqual(
    sorted.map((t) => t.id),
    ["pos", "neg", "none"],
  );
});

test("j/k selection follows the thesis id when live repricing reorders the list", () => {
  const before = ["a", "b", "c"];
  const selected = stepSelectedId(before, null, 1);
  assert.equal(selected, "a");
  const afterReorder = ["c", "a", "b"];
  assert.equal(stepSelectedId(afterReorder, selected, 1), "b");
  assert.equal(stepSelectedId(afterReorder, "gone", -1), "b");
  assert.equal(stepSelectedId([], "a", 1), null);
});

test("search matches ticker variants and hypothesis text", () => {
  const brk = thesis("brk", { ticker: "BRK.B", note: "保险浮存金" });
  assert.equal(matchesQuery(brk, "brk-b"), true);
  assert.equal(matchesQuery(brk, "BRKB"), true);
  assert.equal(matchesQuery(brk, "浮存金"), true);
  assert.equal(matchesQuery(brk, "nvda"), false);
});

test("the search query survives a reload through the URL", () => {
  const search = buildCockpitViewSearch({
    viewMode: "score",
    filter: "all",
    sortBy: "index",
    query: "英伟达",
  });
  assert.equal(search, `?q=${encodeURIComponent("英伟达")}`);
  const parsed = parseCockpitViewState(Object.fromEntries(new URLSearchParams(search)));
  assert.equal(parsed.query, "英伟达");
});

test("Chinese company names match pinyin initials, apart from ticker variants", () => {
  const company = { ...thesis("nvda", {}), companyName: "英伟达" };
  assert.equal(matchesQuery(company, "YWD"), true);
  assert.equal(matchesQuery({ ...company, companyName: "腾讯控股" }, "txkg"), true);
  assert.equal(matchesQuery({ ...company, companyName: "中国银行" }, "zgyh"), true);
  assert.equal(matchesQuery(company, "tx"), false);
});

test("the buy-zone filter selects the exact 15% hurdle subset shown in the dashboard count", async () => {
  const { matchesFilter, computeFilterCounts } = await import("./cockpit-collection");
  const { getStaticSampleDossier, calculatePortfolioAnalytics } = await import("@kanon/core");
  const sample = getStaticSampleDossier("nvda")?.thesis;
  if (!sample) throw new Error("Missing sample");
  const below = {
    ...sample,
    valuation: {
      ...sample.valuation,
      currentPrice: 135,
      riskRewardRatio: 1,
      convictionZone: "balanced" as const,
    },
  };
  const above = { ...sample, valuation: { ...sample.valuation, currentPrice: 10000 } };
  const all = [below, above, { ...below, status: "archived_veto" as const }];
  const expected = calculatePortfolioAnalytics(all).inBuyZoneCount;
  assert.equal(expected, 1);
  assert.deepEqual(
    all.filter((t) => matchesFilter(t, "hurdle", "")),
    [below],
  );
  assert.equal(computeFilterCounts(all, "").hurdle, expected);
  assert.equal(matchesFilter(below, "attractive", ""), false);
  assert.equal(parseCockpitViewState({ filter: "hurdle" }).filter, "hurdle");
});

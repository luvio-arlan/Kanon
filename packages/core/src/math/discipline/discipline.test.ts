import { describe, expect, it } from "vitest";
import type { Hypothesis } from "../../schemas/thesis";
import type { SecQuarterlyFinancial } from "../../schemas/v4-extensions";
import { calculateValuationScenarios } from "../valuation-scenarios";
import {
  applyDailyGate,
  type DisciplineSignal,
  evaluateIrrLadderEntry,
  evaluateKpiFalsified,
  evaluatePositionLimit,
  evaluateReviewOverdue,
  parseDisciplineMarks,
} from "./index";

const ADVICE_RE = /建议|买入|卖出|加仓|减仓|清仓|止损|buy|sell/i;

function expectFactOnly(signal: DisciplineSignal) {
  expect(signal.fire).toBe(true);
  expect(`${signal.title}\n${signal.body}`).not.toMatch(ADVICE_RE);
}

const SUMMARY = calculateValuationScenarios({
  currentPrice: 108,
  horizonYears: 3,
  bear: { eps: 7.5, peMultiple: 12 },
  base: { eps: 12.5, peMultiple: 14 },
  bull: { eps: 16.0, peMultiple: 16 },
});

describe("irr_ladder_entry", () => {
  const run = (price: number, previousKey: string | null) =>
    evaluateIrrLadderEntry({ ticker: "MU", summary: SUMMARY, price, previousKey });

  it("fires on entering a rung and states the rung facts only", () => {
    const s = run(100, null);
    expect(s.key).toBe("20");
    expectFactOnly(s);
    expect(s.title).toBe("MU 价格进入 20% IRR 区间");
    expect(s.body).toContain("$101.27");
  });

  it("fires again only when a higher rung is entered; drifting up never fires", () => {
    expect(run(100, "20").fire).toBe(false);
    expect(run(89, "20")).toMatchObject({ key: "25", fire: true });
    expect(run(120, "25")).toMatchObject({ key: "10", fire: false });
    expect(run(140, "10")).toMatchObject({ key: null, fire: false });
  });
});

const quarter = (grossMarginPct: number): SecQuarterlyFinancial => ({
  periodLabel: "Q3 FY2026",
  endDate: "2026-09-30",
  revenue: 100,
  grossProfit: grossMarginPct,
  grossMarginPct,
  operatingIncome: null,
  netIncome: null,
  freeCashFlow: null,
  dilutedEps: null,
  revenueYoYPct: null,
  grossMarginYoYBps: null,
});

const HYPOTHESES: Hypothesis[] = [
  {
    id: "h1",
    title: "毛利率守住 60%",
    metricLabel: "毛利率",
    threshold: ">= 60%",
    status: "validated",
    note: "",
    kpiRule: { metricKey: "grossMarginPct", operator: ">=", targetValue: 60 },
  },
  { id: "h2", title: "无机读规则", metricLabel: "-", threshold: "-", status: "watching", note: "" },
];

describe("kpi_falsified", () => {
  const run = (gm: number, previousKey: string | null) =>
    evaluateKpiFalsified({
      ticker: "NVDA",
      hypotheses: HYPOTHESES,
      annuals: [],
      quarterlies: [quarter(gm)],
      previousKey,
    });

  it("does not substitute quarterly YoY for annual CAGR", () => {
    const base = HYPOTHESES[0];
    if (!base) throw new Error("Missing hypothesis");
    expect(
      evaluateKpiFalsified({
        ticker: "MU",
        hypotheses: [
          { ...base, kpiRule: { metricKey: "revenueCagrPct", operator: ">=", targetValue: 10 } },
        ],
        annuals: [],
        quarterlies: [{ ...quarter(50), revenueYoYPct: -20 }],
        previousKey: null,
      }).fire,
    ).toBe(false);
  });

  it("fires when a machine-readable KPI flips to 削弱", () => {
    const s = run(52.1, null);
    expect(s.key).toBe("h1");
    expectFactOnly(s);
    expect(s.body).toBe("毛利率守住 60%：Q3 FY2026 实测 52.1%，偏离红线 >= 60%，判定为「削弱」。");
  });

  it("stays quiet while still failing and re-arms after the KPI recovers", () => {
    expect(run(52.1, "h1")).toMatchObject({ key: "h1", fire: false });
    expect(run(64, "h1")).toMatchObject({ key: null, fire: false });
  });
});

describe("position_limit_breach", () => {
  const run = (weightPct: number | null, previousKey: string | null) =>
    evaluatePositionLimit({ ticker: "NVDA", weightPct, limitPct: 15, previousKey });

  it("fires on crossing above the single-name cap", () => {
    const s = run(18.26, null);
    expectFactOnly(s);
    expect(s.title).toBe("NVDA 仓位 18.3% 超过上限 15%");
  });

  it("is edge-triggered and never guesses an unpriced weight", () => {
    expect(run(18, "breach").fire).toBe(false);
    expect(run(15, "breach")).toMatchObject({ key: null, fire: false });
    expect(run(null, "breach")).toMatchObject({ key: "breach", fire: false });
  });
});

describe("review_overdue", () => {
  const filings = [
    { form: "8-K", filingDate: "2026-11-25", accessionNumber: "a-8k" },
    { form: "10-Q", filingDate: "2026-11-01", accessionNumber: "a-10q" },
    { form: "10-K", filingDate: "2026-02-20", accessionNumber: "a-10k" },
  ];
  const run = (today: string, lastReviewDate: string | null, previousKey: string | null = null) =>
    evaluateReviewOverdue({
      ticker: "NVDA",
      filings,
      lastReviewDate,
      today,
      graceDays: 14,
      previousKey,
    });

  it("fires once the latest 10-Q passes the grace window without a review", () => {
    expect(run("2026-11-15", null).fire).toBe(false);
    const s = run("2026-11-20", "2026-08-30");
    expect(s.key).toBe("a-10q");
    expectFactOnly(s);
    expect(s.body).toBe("10-Q 于 2026-11-01 发布，已过 19 天，此后尚无季度复盘。");
  });

  it("clears after a review dated on/after the filing and alerts once per filing", () => {
    expect(run("2026-11-20", "2026-11-03").key).toBeNull();
    expect(run("2026-11-21", null, "a-10q").fire).toBe(false);
  });
});

describe("daily gate", () => {
  it("lets a rule fire at most once per UTC day and retries a gated event tomorrow", () => {
    const first = applyDailyGate(undefined, { key: "20", fire: true }, "2026-12-06");
    expect(first).toEqual({ fire: true, next: { key: "20", day: "2026-12-06" } });
    const sameDay = applyDailyGate(first.next, { key: "25", fire: true }, "2026-12-06");
    expect(sameDay).toEqual({ fire: false, next: { key: "20", day: "2026-12-06" } });
    const nextDay = applyDailyGate(sameDay.next, { key: "25", fire: true }, "2026-12-07");
    expect(nextDay.fire).toBe(true);
    const cleared = applyDailyGate(nextDay.next, { key: null, fire: false }, "2026-12-07");
    expect(cleared.next).toEqual({ key: null, day: "2026-12-07" });
  });

  it("parses rule state defensively", () => {
    expect(parseDisciplineMarks(null)).toEqual({});
    expect(parseDisciplineMarks("breach")).toEqual({});
    expect(parseDisciplineMarks("{bad")).toEqual({});
    expect(parseDisciplineMarks('{"th":{"key":"20","day":"2026-12-06"}}')).toEqual({
      th: { key: "20", day: "2026-12-06" },
    });
  });
});

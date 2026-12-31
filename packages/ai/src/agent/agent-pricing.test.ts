import {
  getStaticSampleDossier,
  INTAKE_LOCAL_ONLY_MARKER,
  type MarketQuoteSnapshot,
} from "@kanon/core";
import { expect, it, vi } from "vitest";
import { askResearchIc, planAskExecution } from "./ask-ic";
import { runLiveMarketRegimeTool } from "./market-catalyst-tools";
import { streamResearchAgent } from "./run-research-agent";

const doc = getStaticSampleDossier("nvda");
if (!doc?.secSnapshot) throw new Error("sample");
const ctx = { thesis: doc.thesis, secSnapshot: doc.secSnapshot, localOnly: true };
const quote: MarketQuoteSnapshot = {
  ticker: "NVDA",
  currency: "USD",
  sessionState: "POST",
  regularPrice: 120,
  previousClose: 115,
  regularChange: 5,
  regularChangePct: 4.35,
  preMarketPrice: null,
  preMarketChange: null,
  preMarketChangePct: null,
  postMarketPrice: 125,
  postMarketChange: 5,
  postMarketChangePct: 4.17,
  effectivePrice: 125,
  dayLow: null,
  dayHigh: null,
  fiftyTwoWeekLow: null,
  fiftyTwoWeekHigh: null,
  fiftyTwoWeekPositionPct: null,
  volume: null,
  source: "fmp",
  tier: "paid",
  asOf: "2026-12-30T22:15:00Z",
  latencyMs: 100,
  retrievedAt: "2026-12-30T22:16:00Z",
  timeBasis: "market",
};
const question = "现价隐含的 EPS 增速与历史有何区别？";
const expected = {
  currentPrice: 125,
  referencePrice: ctx.thesis.currentPrice,
  source: "fmp",
  label: "盘后价",
  quoteAsOf: quote.asOf,
  retrievedAt: quote.retrievedAt,
};

it("retains the precise price source and uses it for both the IC verdict and Ask", async () => {
  const ref = await askResearchIc({ ...ctx, question });
  const live = await askResearchIc({ ...ctx, question, marketQuote: quote });
  expect(ref.priceEvidence).toMatchObject({
    source: "reference",
    currentPrice: ctx.thesis.currentPrice,
  });
  expect(live.priceEvidence).toMatchObject(expected);
  expect(live.answer).toContain("125.00");
  expect(live.answer).toContain("盘后价");
  expect(live.answer.match(/隐含 EPS 年化增速 [\d.]+%/)?.[0]).not.toEqual(
    ref.answer.match(/隐含 EPS 年化增速 [\d.]+%/)?.[0],
  );
  expect(ctx.thesis.currentPrice).toBe(expected.referencePrice);
  const wrong = await askResearchIc({ ...ctx, question, marketQuote: { ...quote, ticker: "MU" } });
  expect(wrong.priceEvidence).toEqual(ref.priceEvidence);
  const unrelated = await askResearchIc({
    ...ctx,
    marketQuote: quote,
    question: "FY27 Q2 的毛利率同比变化？",
  });
  expect(unrelated.priceEvidence).toBeUndefined();
});
it("delivers evidence before waiting on market data, runs the tool once, then prices the full review", async () => {
  const hydrate = vi.fn(async () => ({ marketQuote: quote }));
  const stream = streamResearchAgent(ctx, hydrate);
  expect((await stream.next()).value).toMatchObject({
    type: "trace_start",
    toolName: "inspect_sec_forensics",
  });
  expect((await stream.next()).value).toMatchObject({
    type: "trace_done",
    trace: { stepIndex: 1, citation: expect.stringContaining("FY2026") },
  });
  expect(hydrate).not.toHaveBeenCalled();
  const events = [];
  for await (const event of stream) events.push(event);
  expect(hydrate).toHaveBeenCalledTimes(1);
  expect(events.some((e) => e.type === "trace_done" && e.trace.stepIndex === 1)).toBe(false);
  expect(events.at(-1)).toMatchObject({
    type: "briefing_ready",
    briefing: { priceBasis: 125, priceEvidence: expected },
  });
});
it("does not start external requests when stopped after receiving the first evidence", async () => {
  const ctrl = new AbortController();
  const hydrate = vi.fn(async () => ({ marketQuote: quote }));
  const stream = streamResearchAgent({ ...ctx, abortSignal: ctrl.signal }, hydrate);
  await stream.next();
  await stream.next();
  ctrl.abort();
  expect((await stream.next()).done).toBe(true);
  expect(hydrate).not.toHaveBeenCalled();
});

it("uses the selected quote for the trace and never fills in a missing extended-hours change", () => {
  const q = { ...quote, postMarketChangePct: null };
  const missing = runLiveMarketRegimeTool(ctx.thesis, q);
  expect(missing.finding).toContain("盘后价");
  expect(missing.finding).toContain("涨跌幅缺失");
  expect(missing.finding).not.toContain("(0%)");
  expect(missing.finding).not.toContain("实时行情");
  expect(missing.citation).toContain(q.asOf);
  const wrong = runLiveMarketRegimeTool(ctx.thesis, { ...quote, ticker: "MU" });
  expect(wrong.finding).toContain("档案参考价");
  const trade = runLiveMarketRegimeTool(ctx.thesis, {
    ...quote,
    timeBasis: "retrieved",
    postMarketChangePct: 1.1,
  });
  expect(trade.finding).toContain("+4.17%");
  expect(trade.citation).toContain("抓取");
});
it("distinguishes product pricing from the market quote used for valuation", async () => {
  for (const query of [
    "管理层如何解释产品价格下滑？",
    "What is the average selling price in the filing?",
    "电话会提到原材料价格变化了吗？",
  ]) {
    const result = await askResearchIc({ ...ctx, question: query, marketQuote: quote });
    expect(result.priceEvidence).toBeUndefined();
    expect(result.answer).not.toContain("中性目标");
  }
});
it("skips external connections and billable execution for deterministic or restricted answers", () => {
  const input = { ...ctx, localOnly: false, question };
  expect(planAskExecution(input)).toMatchObject({
    local: false,
    needsQuote: true,
    restricted: false,
  });
  expect(
    planAskExecution({
      ...input,
      sourceText: `${"source ".repeat(120)}${INTAKE_LOCAL_ONLY_MARKER}`,
    }),
  ).toMatchObject({ local: true, restricted: true });
  expect(
    planAskExecution({ ...input, question: "最新 10-K/Q 新增风险措辞是什么？" }),
  ).toMatchObject({ local: true, restricted: false, needsQuote: false });
  expect(planAskExecution({ ...input, question: "现在能买吗？" })).toMatchObject({
    local: true,
    restricted: false,
    needsQuote: false,
  });
});

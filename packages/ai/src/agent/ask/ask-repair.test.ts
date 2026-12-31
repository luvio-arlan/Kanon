import { generateText, Output } from "ai";
import { MockLanguageModelV3 } from "ai/test";
import { expect, it, vi } from "vitest";
import { z } from "zod";
import {
  repairSynthesisIfNeeded,
  verifyOrRepairAskOutput,
} from "../autonomous/ic-synthesis-repair";

const evidence = new Map([["q", "FY2025 毛利率 72%，营业利润率 45%，营收 10 USD。"]]);
const resolveCitations = (ids: string[]) => ids;
function attempt(answer: string, newAnswer: string) {
  const output = { answer, citations: ["q"] };
  const meta = { usage: { promptTokens: 1, completionTokens: 2 } };
  const repair = vi.fn(async (_hint: string) => ({
    output: { ...output, answer: newAnswer },
    usage: { inputTokens: 4, outputTokens: 3 },
  }));
  return {
    repair,
    meta,
    result: verifyOrRepairAskOutput({ output, meta, repair, evidence, resolveCitations }),
  };
}
it("repairs a real metric swap once and counts both completions", async () => {
  const good = "FY2025 毛利率 72%。";
  const r = attempt("FY2025 毛利率 45%。", good);
  expect(await r.result).toMatchObject({ ok: true, answer: good });
  expect(r.repair).toHaveBeenCalledTimes(1);
  expect(r.repair.mock.calls[0]?.[0]).toContain("45%");
  expect(r.meta.usage).toEqual({ promptTokens: 5, completionTokens: 5 });
});
it("keeps an earlier answer flagged when repair invents an amount", async () => {
  const original = "FY2025 毛利率 78%。";
  const r = attempt(original, "FY2025 营收 15 USD。");
  expect(await r.result).toMatchObject({ ok: true, answer: original });
  expect(r.repair).toHaveBeenCalledTimes(1);
});
it("falls back if a currency error survives the repair", async () => {
  const r = attempt("FY2025 营收 10 GBP。", "FY2025 营收 10 EUR。");
  expect(await r.result).toMatchObject({ ok: false });
  expect(r.repair).toHaveBeenCalledTimes(1);
});
it("does not spend a second call on grounded or qualitative answers", async () => {
  for (const answer of ["FY2025 营收 10 USD。", "核对费用率与收入确认口径。"]) {
    const r = attempt(answer, "");
    expect(await r.result).toMatchObject({ ok: true, answer });
    expect(r.repair).not.toHaveBeenCalled();
  }
});
it("counts a charged repair even when it failed JSON validation", async () => {
  const meta = { usage: { promptTokens: 1, completionTokens: 1 } };
  const model = new MockLanguageModelV3({
    doGenerate: {
      content: [{ type: "text", text: "not json" }],
      finishReason: { unified: "stop", raw: "stop" },
      warnings: [],
      usage: {
        inputTokens: { total: 9, noCache: 9, cacheRead: 0, cacheWrite: 0 },
        outputTokens: { total: 7, text: 7, reasoning: 0 },
      },
    },
  });
  const result = await verifyOrRepairAskOutput({
    output: { answer: "FY2025 营收 10 GBP。", citations: ["q"] },
    meta,
    evidence,
    resolveCitations,
    repair: async () =>
      generateText({
        model,
        prompt: "repair",
        output: Output.object({
          schema: z.object({ answer: z.string(), citations: z.array(z.string()) }),
        }),
      }),
  });
  expect(result.ok).toBe(false);
  expect(meta.usage).toEqual({ promptTokens: 10, completionTokens: 8 });
});
it("rejects a trade call even with valid figures and never pays to rephrase it", async () => {
  const r = attempt("FY2025 毛利率 72%。建议立即买入。", "");
  expect(await r.result).toMatchObject({ ok: false, reason: expect.stringContaining("交易") });
  expect(r.repair).not.toHaveBeenCalled();
});
it("checks a repaired answer before release and keeps both usage records", async () => {
  const r = attempt("FY2025 毛利率 45%。", "FY2025 毛利率 72%。股价将会大涨。");
  expect(await r.result).toMatchObject({ ok: false, reason: expect.stringContaining("交易") });
  expect(r.meta.usage).toEqual({ promptTokens: 5, completionTokens: 5 });
});
it.each([
  ["FY2025 毛利率 83% [T1]。", false],
  ["FY2025 毛利率 72% [T1]。", true],
] as const)(
  "does not replace analysis with a repair of equal or worse grounding: %s",
  async (verdict, accept) => {
    const field = "需要继续跟踪下一期的财务披露。";
    const synth = {
      verdict: "FY2025 毛利率 81% [T1]。",
      bullSynthesis: field,
      bearRebuttal: field,
      bearCritique: field,
      accountingCheck: field,
      customProposals: [],
    };
    const model = new MockLanguageModelV3({
      doGenerate: {
        content: [{ type: "text", text: JSON.stringify({ ...synth, verdict }) }],
        finishReason: { unified: "stop", raw: "stop" },
        warnings: [],
        usage: {
          inputTokens: { total: 9, noCache: 9, cacheRead: 0, cacheWrite: 0 },
          outputTokens: { total: 7, text: 7, reasoning: 0 },
        },
      },
    });
    const sources = new Map([["T1", { citation: "T1", finding: "FY2025 毛利率 72%。" }]]);
    const result = await repairSynthesisIfNeeded({ model, synth, prompt: "repair", sources });
    expect(result.synth.verdict).toBe(accept ? verdict : synth.verdict);
    expect(result.usage).toEqual({ promptTokens: 9, completionTokens: 7 });
  },
);

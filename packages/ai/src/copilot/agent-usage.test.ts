import { calculateResearchReadiness, INTAKE_LOCAL_ONLY_MARKER } from "@kanon/core";
import { getThesisById } from "@kanon/core/db";
import { createMemoryKanonDb } from "@kanon/core/testing";
import { MockLanguageModelV3 } from "ai/test";
import { afterAll, beforeAll, expect, it, vi } from "vitest";
import { askResearchIc } from "../agent/ask-ic";
import { streamResearchAgent } from "../agent/run-research-agent";
import * as copilot from "./run-copilot";

function mockModel(
  valid: boolean,
  currentPrice: number,
  finish: "stop" | "length" = "stop",
  text = "Grounded committee synthesis",
) {
  const usage = {
    inputTokens: { total: 17, noCache: 17, cacheRead: 0, cacheWrite: 0 },
    outputTokens: { total: 3, text: 3, reasoning: 0 },
  };
  const finishReason = { unified: finish, raw: finish } as const;
  const object = valid
    ? {
        verdict: text,
        bullSynthesis: text,
        bearCritique: text,
        bearRebuttal: text,
        accountingCheck: text,
        customProposals: [
          {
            id: "invented",
            target: "key_debate",
            title: text,
            content: "Revenue reached $888.8B",
            rationale: text,
            citation: "Investigation summary",
          },
          {
            id: "grounded",
            target: "pre_mortem",
            title: text,
            content: `Current price is $${currentPrice} per share`,
            rationale: text,
            citation: "Thesis dossier",
          },
        ],
      }
    : {};
  return new MockLanguageModelV3({
    doGenerate: {
      content: [{ type: "text", text: "Revenue reached $888.8B" }],
      usage,
      finishReason,
      warnings: [],
    },
    doStream: {
      stream: new ReadableStream({
        start(controller) {
          controller.enqueue({ type: "text-start", id: "1" });
          controller.enqueue({ type: "text-delta", id: "1", delta: JSON.stringify(object) });
          controller.enqueue({ type: "text-end", id: "1" });
          controller.enqueue({
            type: "finish",
            finishReason,
            usage: { ...usage, inputTokens: { ...usage.inputTokens, total: 21 } },
          });
          controller.close();
        },
      }),
    },
  });
}
let memory: Awaited<ReturnType<typeof createMemoryKanonDb>>;
beforeAll(async () => {
  memory = await createMemoryKanonDb();
});
afterAll(async () => {
  await memory.close();
});
it.each([
  [true, "stop", undefined],
  [false, "stop", /结构校验/],
  [false, "length", /长度上限/],
] as const)(
  "meters both model stages even if synthesis validation fails: %s (%s)",
  async (valid, finish, reason) => {
    const thesis = await getThesisById(memory.db, "thesis-mu");
    if (!thesis) throw new Error("Missing test thesis");
    const model = mockModel(valid, thesis.currentPrice, finish);
    const resolve = vi.spyOn(copilot, "resolveByokModel").mockReturnValue(model);
    const onUsage = vi.fn();
    try {
      let engine: string | undefined;
      for await (const event of streamResearchAgent({ thesis, secSnapshot: null, onUsage })) {
        if (event.type === "briefing_ready") {
          engine = event.briefing.engine;
          expect(event.briefing.convictionScore).toBe(calculateResearchReadiness(thesis).scorePct);
          const ids = event.briefing.proposals.map((p) => p.id);
          expect(ids).not.toContain("llm-invented");
          if (valid) expect(ids).toContain("llm-grounded");
          expect(event.briefing.fallbackReason ?? "").toMatch(reason ?? /^$/);
        }
      }
      expect(engine).toBe(valid ? "vercel-ai-sdk" : "grounded-local");
      expect(onUsage).toHaveBeenNthCalledWith(1, { promptTokens: 34, completionTokens: 6 });
      expect(onUsage).toHaveBeenLastCalledWith({ promptTokens: 55, completionTokens: 9 });
    } finally {
      resolve.mockRestore();
    }
  },
);

it("does not emit zero-token usage when aborted or failing before LLM usage", async () => {
  const thesis = await getThesisById(memory.db, "thesis-mu");
  if (!thesis) throw new Error("Missing test thesis");
  const failing = new MockLanguageModelV3({
    doGenerate: async () => {
      throw new Error("upstream unreachable");
    },
    doStream: async () => {
      throw new Error("upstream unreachable");
    },
  });
  const resolve = vi.spyOn(copilot, "resolveByokModel").mockReturnValue(failing);
  const onUsage = vi.fn();
  try {
    for await (const _ev of streamResearchAgent({ thesis, secSnapshot: null, onUsage })) {
      void _ev;
    }
    expect(onUsage).not.toHaveBeenCalled();
  } finally {
    resolve.mockRestore();
  }
});

it("keeps marked source text local even if a provider is configured", async () => {
  const thesis = await getThesisById(memory.db, "thesis-mu");
  if (!thesis) throw new Error("Missing test thesis");
  const sourceText = `${INTAKE_LOCAL_ONLY_MARKER}\nRevenue increased by 10% in our latest quarter.`;
  const byok = { provider: "openai" as const, apiKey: "fixture", baseUrl: "invalid" };
  expect(copilot.resolveByokModel(byok, sourceText)).toBeNull();
  const result = await copilot.runThesisCopilot({
    action: "earnings_digest",
    thesis,
    secSnapshot: null,
    sourceText,
    byok,
  });
  expect(result.engine).toBe("grounded-local");
});

it.each(["E2", "E7"])(
  "checks the supplied snippet, rejects unknown citations and preserves usage: %s",
  async (id) => {
    const thesis = await getThesisById(memory.db, "thesis-mu");
    if (!thesis) throw new Error("Missing test thesis");
    const model = new MockLanguageModelV3({
      doGenerate: {
        content: [
          {
            type: "text",
            text: JSON.stringify({
              answer: "FY2025 gross margin was 72%. FY2025 gross margin was 99%.",
              citations: [id, id],
            }),
          },
        ],
        finishReason: { unified: "stop", raw: "stop" },
        warnings: [],
        usage: {
          inputTokens: { total: 3, noCache: 3, cacheRead: 0, cacheWrite: 0 },
          outputTokens: { total: 4, text: 4, reasoning: 0 },
        },
      },
    });
    const resolve = vi.spyOn(copilot, "resolveByokModel").mockReturnValue(model);
    try {
      const result = await askResearchIc({
        thesis,
        secSnapshot: null,
        question: "FY2025 gross margin?",
        sourceText: `FY2025 gross margin was 72%. ${"data ".repeat(150)} FY2025 gross margin was 99%.`,
      });
      expect(model.doGenerateCalls).toHaveLength(id === "E2" ? 2 : 1);
      expect(result.usage?.completionTokens).toBe(id === "E2" ? 8 : 4);
      expect(result.evidence?.some((e) => e.text.includes("99%"))).toBe(false);
      if (id === "E2") {
        expect(result.citations).toHaveLength(1);
        expect(result.groundingReport?.results.map((r) => r.status)).toEqual([
          "verified",
          "unverified",
        ]);
      } else {
        expect(result.engine).toBe("grounded-local");
        expect(result.fallbackReason).toContain("引用");
      }
    } finally {
      resolve.mockRestore();
    }
  },
);

it("records spent tokens when the Ask IC model returns an unparseable object", async () => {
  const thesis = await getThesisById(memory.db, "thesis-mu");
  if (!thesis) throw new Error("Missing test thesis");
  const model = new MockLanguageModelV3({
    doGenerate: {
      content: [{ type: "text", text: "not json" }],
      finishReason: { unified: "stop", raw: "stop" },
      warnings: [],
      usage: {
        inputTokens: { total: 11, noCache: 11, cacheRead: 0, cacheWrite: 0 },
        outputTokens: { total: 5, text: 5, reasoning: 0 },
      },
    },
  });
  const resolve = vi.spyOn(copilot, "resolveByokModel").mockReturnValue(model);
  try {
    const result = await askResearchIc({ thesis, secSnapshot: null, question: "毛利率趋势？" });
    expect(result.engine).toBe("grounded-local");
    expect(result.fallbackReason).toBeDefined();
    expect(result.usage).toEqual({ promptTokens: 11, completionTokens: 5 });
  } finally {
    resolve.mockRestore();
  }
});

it("falls back to local evidence when reasoning exhausts the output budget", async () => {
  const thesis = await getThesisById(memory.db, "thesis-mu");
  if (!thesis) throw new Error("Missing test thesis");
  const model = new MockLanguageModelV3({
    doGenerate: {
      content: [],
      finishReason: { unified: "length", raw: "length" },
      warnings: [],
      usage: {
        inputTokens: { total: 7, noCache: 7, cacheRead: 0, cacheWrite: 0 },
        outputTokens: { total: 1200, text: 1200, reasoning: 0 },
      },
    },
  });
  const resolve = vi.spyOn(copilot, "resolveByokModel").mockReturnValue(model);
  try {
    const result = await askResearchIc({ thesis, secSnapshot: null, question: "毛利率趋势？" });
    expect(result.engine).toBe("grounded-local");
    expect(result.fallbackReason).toContain("本地证据");
    expect(result.usage).toEqual({ promptTokens: 7, completionTokens: 1200 });
  } finally {
    resolve.mockRestore();
  }
});

it("verifies all 5 IC briefing fields and runs a single repair turn when synthesis fabricates a figure", async () => {
  const thesis = await getThesisById(memory.db, "thesis-mu");
  if (!thesis) throw new Error("Missing test thesis");
  const usage = {
    inputTokens: { total: 10, noCache: 10, cacheRead: 0, cacheWrite: 0 },
    outputTokens: { total: 5, text: 5, reasoning: 0 },
  };
  const finishReason = { unified: "stop", raw: "stop" } as const;
  const badSynth = {
    verdict: "FY2025 revenue jumped to $999.9B which confirms our thesis.",
    bullSynthesis: "Grounded bull synthesis without fabricated numbers.",
    bearCritique: "Grounded bear critique without fabricated numbers.",
    bearRebuttal: "Grounded rebuttal without fabricated numbers.",
    accountingCheck: "Grounded accounting check without fabricated numbers.",
    customProposals: [],
  };
  const repairedSynth = {
    ...badSynth,
    verdict: `标的 ${thesis.companyName} (${thesis.ticker}) 现价 $${thesis.currentPrice}，维持审慎跟踪。`,
  };
  const model = new MockLanguageModelV3({
    doGenerate: [
      {
        content: [{ type: "text", text: "Investigation complete." }],
        usage,
        finishReason,
        warnings: [],
      },
      {
        content: [{ type: "text", text: "Follow-up investigation complete." }],
        usage,
        finishReason,
        warnings: [],
      },
      {
        content: [{ type: "text", text: JSON.stringify(repairedSynth) }],
        usage,
        finishReason,
        warnings: [],
      },
    ],
    doStream: {
      stream: new ReadableStream({
        start(controller) {
          controller.enqueue({ type: "text-start", id: "1" });
          controller.enqueue({ type: "text-delta", id: "1", delta: JSON.stringify(badSynth) });
          controller.enqueue({ type: "text-end", id: "1" });
          controller.enqueue({ type: "finish", finishReason, usage });
          controller.close();
        },
      }),
    },
  });
  const resolve = vi.spyOn(copilot, "resolveByokModel").mockReturnValue(model);
  try {
    let briefing: { verdict: string; groundingReport?: { unverifiedClaims: number } } | undefined;
    for await (const event of streamResearchAgent({ thesis, secSnapshot: null })) {
      if (event.type === "briefing_ready") briefing = event.briefing;
    }
    expect(briefing?.verdict).not.toContain("$999.9B");
    expect(briefing?.groundingReport?.unverifiedClaims).toBe(0);
  } finally {
    resolve.mockRestore();
  }
});
it("suppresses unsafe partial and final synthesis while retaining both usage stages", async () => {
  const thesis = await getThesisById(memory.db, "thesis-mu");
  if (!thesis) throw new Error("Missing test thesis");
  const model = mockModel(true, thesis.currentPrice, "stop", "根据模型，建议立即买入这只股票。");
  const resolve = vi.spyOn(copilot, "resolveByokModel").mockReturnValue(model);
  const onUsage = vi.fn();
  try {
    const events = [];
    for await (const e of streamResearchAgent({ thesis, secSnapshot: null, onUsage }))
      events.push(e);
    expect(JSON.stringify(events)).not.toContain("建议立即买入");
    expect(events.find((e) => e.type === "briefing_ready")).toMatchObject({
      briefing: { engine: "grounded-local", fallbackReason: expect.stringContaining("交易") },
    });
    expect(onUsage).toHaveBeenLastCalledWith({ promptTokens: 55, completionTokens: 9 });
  } finally {
    resolve.mockRestore();
  }
});

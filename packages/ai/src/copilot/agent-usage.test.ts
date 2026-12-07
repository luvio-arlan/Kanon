import { calculateResearchReadiness } from "@kanon/core";
import { getThesisById } from "@kanon/core/db";
import { createMemoryKanonDb } from "@kanon/core/testing";
import { MockLanguageModelV3 } from "ai/test";
import { afterAll, beforeAll, expect, it, vi } from "vitest";
import { streamResearchAgent } from "../agent/run-research-agent";
import * as copilot from "./run-copilot";

function mockModel(valid: boolean, currentPrice: number, finish: "stop" | "length" = "stop") {
  const usage = {
    inputTokens: { total: 17, noCache: 17, cacheRead: 0, cacheWrite: 0 },
    outputTokens: { total: 3, text: 3, reasoning: 0 },
  };
  const finishReason = { unified: finish, raw: finish } as const;
  const text = "Grounded committee synthesis";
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
      expect(onUsage).toHaveBeenNthCalledWith(1, { promptTokens: 17, completionTokens: 3 });
      expect(onUsage).toHaveBeenLastCalledWith({ promptTokens: 38, completionTokens: 6 });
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

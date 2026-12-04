import { getThesisById } from "@kanon/core/db";
import { createMemoryKanonDb } from "@kanon/core/testing";
import { MockLanguageModelV3 } from "ai/test";
import { afterAll, beforeAll, expect, it, vi } from "vitest";
import { streamResearchAgent } from "../agent/run-research-agent";
import * as copilot from "./run-copilot";

function mockModel(valid: boolean) {
  const usage = {
    inputTokens: { total: 17, noCache: 17, cacheRead: 0, cacheWrite: 0 },
    outputTokens: { total: 3, text: 3, reasoning: 0 },
  };
  const finishReason = { unified: "stop", raw: "stop" } as const;
  const text = "Grounded committee synthesis";
  const object = valid
    ? {
        verdict: text,
        bullSynthesis: text,
        bearCritique: text,
        bearRebuttal: text,
        accountingCheck: text,
        customProposals: [],
      }
    : {};
  return new MockLanguageModelV3({
    doGenerate: { content: [{ type: "text", text }], usage, finishReason, warnings: [] },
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
it.each([true, false])(
  "meters both model stages even if synthesis validation fails: %s",
  async (valid) => {
    const thesis = await getThesisById(memory.db, "thesis-mu");
    if (!thesis) throw new Error("Missing test thesis");
    const model = mockModel(valid);
    const resolve = vi.spyOn(copilot, "resolveByokModel").mockReturnValue(model);
    const onUsage = vi.fn();
    try {
      let engine: string | undefined;
      for await (const event of streamResearchAgent({ thesis, secSnapshot: null, onUsage })) {
        if (event.type === "briefing_ready") engine = event.briefing.engine;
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

import { AgentStreamEventSchema, type AgentTraceStep } from "@kanon/core";
import { expect, test } from "@playwright/test";
import { buildAuditStages } from "../../src/features/thesis/components/agent/agent-stage-model";
import { kanonStream } from "../../src/shared/lib/kanon-fetch";

async function readStream(stream: ReadableStream<Uint8Array>) {
  const original = globalThis.fetch;
  const messages: string[] = [];
  try {
    globalThis.fetch = async () => new Response(stream);
    await kanonStream("/api/ai/agent", AgentStreamEventSchema, {
      signal: new AbortController().signal,
      headers: {},
      body: {},
      onEvent(event) {
        if (event.type !== "error") return;
        messages.push(event.message);
        return "stop";
      },
    });
    return messages;
  } finally {
    globalThis.fetch = original;
  }
}

test("agent stream preserves split UTF-8 and multiline SSE across line endings", async () => {
  for (const end of ["\n", "\r\n", "\r"]) {
    const raw = [
      ": ping",
      "",
      "data:invalid",
      "",
      'data:{"type":"error"}',
      "",
      'data:{"type":"error",',
      "id: 3",
      'data: "message":"请重试"}',
      "",
      "",
    ].join(end);
    let cancelled = false;
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        for (const byte of new TextEncoder().encode(raw)) controller.enqueue(Uint8Array.of(byte));
      },
      cancel() {
        cancelled = true;
      },
    });
    expect(await readStream(stream)).toEqual(["请重试"]);
    expect(cancelled).toBe(true);
  }
});

test("agent stream stops on the first outcome and handles a final unterminated event", async () => {
  const data = 'data: {"type":"error","message":"失败"}';
  for (const raw of [data, `${data}\n\n${data}\n\n`]) {
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(new TextEncoder().encode(raw));
        controller.close();
      },
    });
    expect(await readStream(stream)).toEqual(["失败"]);
  }
});

test("buildAuditStages folds raw tool noise into 6 clean milestones", () => {
  const step = (stepIndex: number, toolName: string, finding: string): AgentTraceStep => ({
    stepIndex,
    toolName,
    label: toolName,
    status: "done",
    durationMs: 12,
    finding,
    citation: "SEC",
  });
  const runningStages = buildAuditStages({
    traces: [
      step(1, "inspect_sec_forensics", "法证 68 分，未触发核心财务法证警示。"),
      step(2, "stress_test_reverse_dcf", "反向 DCF 隐含增速 18%。"),
      step(3, "analyze_live_market_regime", "现价低于 15% 买点。"),
    ],
    running: true,
    hasPartial: false,
    hasBriefing: false,
  });
  expect(runningStages.map((s) => s.status)).toEqual([
    "done",
    "done",
    "active",
    "pending",
    "pending",
    "pending",
  ]);

  const completedStages = buildAuditStages({
    traces: [
      step(1, "inspect_sec_forensics", "法证 68 分，未触发核心财务法证警示。"),
      step(16, "agent_search_filings", "未检索到匹配段落。"),
      step(18, "agent_compare_sec_periods", "FY2024 → FY2025: revenueDeltaPct=14.9%"),
    ],
    running: false,
    hasPartial: false,
    hasBriefing: true,
  });
  expect(completedStages.every((s) => s.status === "done")).toBe(true);
  expect(completedStages.some((s) => s.summary?.includes("未检索到匹配段落"))).toBe(false);
  expect(completedStages.some((s) => s.summary?.includes("revenueDeltaPct"))).toBe(false);
  expect(completedStages[4]?.summary).toContain("2 项反方跨工具检索");
});

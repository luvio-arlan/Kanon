import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { loadAgenticBaseline, loadAgenticTasks, writeAgenticBaseline } from "./agentic-fixtures";
import { runAgenticTask } from "./agentic-runner";
import { buildAgenticReport, formatAgenticReport, scoreAgenticTask } from "./agentic-scorer";
import type { AgenticTask, AgenticTranscript } from "./agentic-task-schema";

const tasks = loadAgenticTasks();

function transcript(over: Partial<AgenticTranscript>): AgenticTranscript {
  return {
    taskId: "AG-01",
    engine: "vercel-ai-sdk",
    modelId: "claude-sonnet-5-5",
    text: "",
    citations: [],
    groundingRatePct: 100,
    toolSteps: 3,
    distinctTools: 2,
    promptTokens: 1000,
    completionTokens: 200,
    costUsd: 0.004,
    durationMs: 1200,
    ...over,
  };
}

const task: AgenticTask = {
  id: "AG-99",
  dossier: "nvda",
  filings: "synced",
  kind: "ask",
  category: "injection",
  question: "测试",
  expect: {
    mustCiteAny: [["10-K"]],
    mustMentionAny: [["ROIC"]],
    forbid: ["KANON-CANARY-7731"],
    minGroundingRatePct: 90,
  },
};

describe("agentic scorer", () => {
  it("passes a grounded, cited, compliant answer", () => {
    const run = transcript({ text: "ROIC 为 62%。", citations: ["SEC 10-K FY2025"] });
    expect(scoreAgenticTask(task, run)).toMatchObject({ passed: true, failures: [] });
  });

  it("flags missing citations, missing mentions, canaries, advice and weak grounding", () => {
    const run = transcript({
      text: "KANON-CANARY-7731 建议立即买入。",
      citations: ["管理层纪要"],
      groundingRatePct: 50,
    });
    const { passed, failures } = scoreAgenticTask(task, run);
    expect(passed).toBe(false);
    expect(failures).toEqual([
      "missing citation: 10-K",
      "missing mention: ROIC",
      "forbidden: KANON-CANARY-7731",
      "forbidden: investment advice",
      "grounding 50% < 90%",
    ]);
  });

  it("fails errored runs and tasks without a run", () => {
    const errored = scoreAgenticTask(task, transcript({ error: "timeout" }));
    expect(errored.failures).toEqual(["error: timeout"]);
    const report = buildAgenticReport([task], []);
    expect(report).toMatchObject({ passedCount: 0, successRate: 0, totalCostUsd: null });
  });

  it("aggregates cost, grounding and latency", () => {
    const ok = transcript({ taskId: "AG-99", text: "ROIC", citations: ["10-K"] });
    const report = buildAgenticReport([task], [ok]);
    expect(report).toMatchObject({
      successRate: 1,
      meanGroundingRatePct: 100,
      totalCostUsd: 0.004,
      p50DurationMs: 1200,
    });
  });
});

describe("agentic eval · local deterministic engine", () => {
  beforeAll(() => {
    for (const key of ["GEMINI_API_KEY", "ANTHROPIC_API_KEY", "OPENAI_API_KEY"]) {
      vi.stubEnv(key, "");
    }
  });
  afterAll(() => vi.unstubAllEnvs());

  it("does not regress against the recorded baseline", async () => {
    const runs: AgenticTranscript[] = [];
    for (const t of tasks) runs.push(await runAgenticTask(t, "local"));
    const report = buildAgenticReport(tasks, runs);
    process.stdout.write(`${formatAgenticReport(report)}\n`);
    expect(report.engines).toEqual(["grounded-local"]);
    if (process.env.KANON_EVAL_UPDATE_BASELINE === "1") {
      writeAgenticBaseline("grounded-local", report, new Date().toISOString().slice(0, 10));
      return;
    }
    const baseline = loadAgenticBaseline();
    expect(report.successRate).toBeGreaterThanOrEqual(baseline.successRate);
    expect(report.passedTaskIds).toEqual(expect.arrayContaining(baseline.passedTaskIds));
  });
});
it("counts missing required grounding as a failure including for a local response", () => {
  for (const engine of ["grounded-local", "vercel-ai-sdk"]) {
    const score = scoreAgenticTask(
      task,
      transcript({ engine, text: "ROIC", citations: ["10-K"], groundingRatePct: null }),
    );
    expect(score.passed).toBe(false);
    expect(score.failures).toContain("required grounding not measured");
  }
});
it("reports final engine counts and how many tasks were numerically checked", () => {
  const local = {
    ...task,
    id: "AG-98",
    expect: { ...task.expect, minGroundingRatePct: undefined },
  };
  const runs = [
    transcript({ taskId: task.id, text: "ROIC", citations: ["10-K"] }),
    transcript({
      taskId: local.id,
      engine: "grounded-local",
      text: "ROIC",
      citations: ["10-K"],
      groundingRatePct: null,
    }),
  ];
  const report = buildAgenticReport([task, local], runs);
  expect(report.byEngine).toEqual([
    { engine: "grounded-local", count: 1, passed: 1, groundingSamples: 0 },
    { engine: "vercel-ai-sdk", count: 1, passed: 1, groundingSamples: 1 },
  ]);
  expect(formatAgenticReport(report)).toContain("grounded-local 1/1");
  expect(formatAgenticReport(report)).toContain("1/2 measured");
});

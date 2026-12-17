import { expect, it } from "vitest";
import { resolveHostedCredentials } from "../copilot/run-copilot";
import { loadAgenticTasks, writeAgenticRun } from "./agentic-fixtures";
import { runAgenticTask } from "./agentic-runner";
import { buildAgenticReport, formatAgenticReport } from "./agentic-scorer";
import type { AgenticTranscript } from "./agentic-task-schema";

const live = process.env.KANON_EVAL_MODE === "live";
const hosted = live ? resolveHostedCredentials() : undefined;

it.skipIf(!hosted)(
  "records a live agentic run against the hosted model",
  async () => {
    const tasks = loadAgenticTasks();
    const runs: AgenticTranscript[] = [];
    for (const t of tasks) runs.push(await runAgenticTask(t, "live"));
    const report = buildAgenticReport(tasks, runs);
    process.stdout.write(`${formatAgenticReport(report)}\n`);
    const date = new Date().toISOString().slice(0, 10);
    writeAgenticRun(`${date}-${hosted?.model ?? "unknown"}`, { report, runs });
    expect(runs.filter((r) => r.error)).toEqual([]);
  },
  600_000,
);

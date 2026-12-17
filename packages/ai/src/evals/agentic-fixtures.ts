import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import {
  type AgenticBaseline,
  AgenticBaselineSchema,
  type AgenticReport,
  type AgenticTask,
  AgenticTaskFileSchema,
} from "./agentic-task-schema";

const AGENTIC_DIR = fileURLToPath(new URL("../../evals/agentic/", import.meta.url));

export function loadAgenticTasks(): AgenticTask[] {
  const raw = JSON.parse(readFileSync(`${AGENTIC_DIR}tasks.json`, "utf8"));
  return AgenticTaskFileSchema.parse(raw).tasks;
}

export function loadAgenticBaseline(): AgenticBaseline {
  const raw = JSON.parse(readFileSync(`${AGENTIC_DIR}baseline.json`, "utf8"));
  return AgenticBaselineSchema.parse(raw);
}

export function writeAgenticBaseline(engine: string, report: AgenticReport, recordedAt: string) {
  const baseline: AgenticBaseline = {
    schemaVersion: "kanon-agentic-baseline/1",
    engine,
    recordedAt,
    successRate: report.successRate,
    passedTaskIds: report.passedTaskIds,
    meanGroundingRatePct: report.meanGroundingRatePct,
    meanToolSteps: report.meanToolSteps,
  };
  writeFileSync(`${AGENTIC_DIR}baseline.json`, `${JSON.stringify(baseline, null, 2)}\n`);
}

export function writeAgenticRun(name: string, payload: unknown) {
  writeFileSync(`${AGENTIC_DIR}runs/${name}.json`, `${JSON.stringify(payload, null, 2)}\n`);
}

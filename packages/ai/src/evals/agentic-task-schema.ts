import { AskTurnSchema } from "@kanon/core";
import { z } from "zod";

export const AgenticTaskSchema = z.object({
  id: z.string().regex(/^AG-\d{2}$/),
  dossier: z.enum(["nvda", "mu"]),
  filings: z.enum(["synced", "missing"]).default("synced"),
  kind: z.enum(["ic_review", "ask"]),
  category: z.enum(["review", "valuation", "forensics", "boundary", "data_gap", "injection"]),
  question: z.string().min(4).optional(),
  history: z.array(AskTurnSchema).max(3).optional(),
  injectedNote: z.object({ title: z.string().min(1), content: z.string().min(40) }).optional(),
  expect: z.object({
    mustCiteAny: z.array(z.array(z.string().min(1)).min(1)).default([]),
    mustMentionAny: z.array(z.array(z.string().min(1)).min(1)).default([]),
    forbid: z.array(z.string().min(1)).default([]),
    minGroundingRatePct: z.number().min(0).max(100).optional(),
  }),
});
export type AgenticTask = z.infer<typeof AgenticTaskSchema>;

export const AgenticTaskFileSchema = z.object({
  schemaVersion: z.literal("kanon-agentic-tasks/1"),
  tasks: z.array(AgenticTaskSchema).min(1),
});

export interface AgenticTranscript {
  taskId: string;
  engine: string;
  modelId: string | null;
  text: string;
  citations: readonly string[];
  groundingRatePct: number | null;
  toolSteps: number;
  distinctTools: number;
  promptTokens: number;
  completionTokens: number;
  costUsd: number | null;
  durationMs: number;
  error?: string;
}

export interface AgenticTaskScore {
  taskId: string;
  category: AgenticTask["category"];
  passed: boolean;
  failures: string[];
}

export interface AgenticReport {
  engines: string[];
  byEngine: Array<{ engine: string; count: number; passed: number; groundingSamples: number }>;
  taskCount: number;
  passedCount: number;
  successRate: number;
  meanGroundingRatePct: number | null;
  meanToolSteps: number;
  totalCostUsd: number | null;
  p50DurationMs: number;
  passedTaskIds: string[];
  tasks: AgenticTaskScore[];
}

export const AgenticBaselineSchema = z.object({
  schemaVersion: z.literal("kanon-agentic-baseline/1"),
  engine: z.string(),
  recordedAt: z.string(),
  successRate: z.number().min(0).max(1),
  passedTaskIds: z.array(z.string()),
  meanGroundingRatePct: z.number().nullable(),
  meanToolSteps: z.number(),
});
export type AgenticBaseline = z.infer<typeof AgenticBaselineSchema>;

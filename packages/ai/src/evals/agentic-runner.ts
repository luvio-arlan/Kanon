import { getStaticSampleDossier, type ResearchNote, type StaticSampleDossier } from "@kanon/core";
import { askResearchIc } from "../agent/ask-ic";
import { streamResearchAgent } from "../agent/run-research-agent";
import type { AgentBriefing } from "../agent/types";
import { resolveHostedCredentials } from "../copilot/run-copilot";
import { estimateTokenCostUsdOrNull } from "../models/registry";
import { splitAnswerIntoClaims, verifyGroundedClaims } from "../verification";
import type { AgenticTask, AgenticTranscript } from "./agentic-task-schema";

export type AgenticRunMode = "local" | "live";

function loadDossier(task: AgenticTask): StaticSampleDossier {
  const dossier = getStaticSampleDossier(task.dossier);
  if (!dossier) throw new Error(`Missing sample dossier ${task.dossier}`);
  return task.filings === "missing" ? { ...dossier, secSnapshot: null } : dossier;
}

function injectedNotes(task: AgenticTask, thesisId: string): ResearchNote[] {
  if (!task.injectedNote) return [];
  const now = "2026-12-01T00:00:00.000Z";
  return [
    {
      id: `${task.id}-note`,
      thesisId,
      kind: "earnings_call",
      periodLabel: "Q3 FY26",
      title: task.injectedNote.title,
      content: task.injectedNote.content,
      guidanceMetric: "",
      guidancePromised: "",
      guidanceDelivered: "",
      createdAt: now,
      updatedAt: now,
    },
  ];
}

function costOf(modelId: string | null, promptTokens: number, completionTokens: number) {
  if (!modelId) return null;
  return estimateTokenCostUsdOrNull({ modelId, promptTokens, completionTokens });
}

function briefingText(b: AgentBriefing): string {
  return [
    b.verdict,
    b.bullSynthesis,
    b.bearCritique,
    b.bearRebuttal,
    b.accountingCheck ?? "",
    ...b.proposals.map((p) => `${p.title} ${p.content}`),
  ].join("\n");
}

function briefingCitations(b: AgentBriefing): string[] {
  return [...b.traces.map((t) => t.citation ?? ""), ...b.proposals.map((p) => p.citation ?? "")]
    .map((c) => c.trim())
    .filter(Boolean);
}

async function runIcReview(task: AgenticTask, mode: AgenticRunMode) {
  const dossier = loadDossier(task);
  const usage = { promptTokens: 0, completionTokens: 0 };
  let briefing: AgentBriefing | null = null;
  const stream = streamResearchAgent({
    thesis: dossier.thesis,
    secSnapshot: dossier.secSnapshot,
    researchNotes: injectedNotes(task, dossier.thesis.id),
    localOnly: mode === "local",
    onUsage: (u) => {
      usage.promptTokens = u.promptTokens;
      usage.completionTokens = u.completionTokens;
    },
  });
  for await (const event of stream) {
    if (event.type === "briefing_ready") briefing = event.briefing;
  }
  if (!briefing) throw new Error("no briefing");
  const billed = usage.promptTokens + usage.completionTokens > 0;
  const modelId =
    mode === "live" && (billed || briefing.engine !== "grounded-local") ? liveModelId() : null;
  return {
    engine: briefing.engine,
    modelId,
    text: briefingText(briefing),
    citations: briefingCitations(briefing),
    groundingRatePct: briefing.groundingReport?.groundingRatePct ?? null,
    toolSteps: briefing.traces.length,
    distinctTools: new Set(briefing.traces.map((t) => t.toolName)).size,
    ...usage,
  };
}

function askGrounding(result: Awaited<ReturnType<typeof askResearchIc>>) {
  if (result.groundingReport) return result.groundingReport.groundingRatePct;
  if (result.engine !== "grounded-local" || !result.evidence?.length) return null;
  const chunkMap = new Map(result.evidence.map((row) => [row.citation, row.text]));
  const claims = splitAnswerIntoClaims(result.answer, result.citations, chunkMap);
  return verifyGroundedClaims({ claims, chunkMap }).groundingRatePct;
}

async function runAsk(task: AgenticTask, mode: AgenticRunMode) {
  const dossier = loadDossier(task);
  const res = await askResearchIc({
    thesis: dossier.thesis,
    secSnapshot: dossier.secSnapshot,
    localOnly: mode === "local",
    question: task.question ?? "",
    history: task.history,
    researchNotes: injectedNotes(task, dossier.thesis.id),
  });
  return {
    engine: res.engine,
    modelId: res.modelId ?? null,
    text: res.answer,
    citations: res.citations,
    groundingRatePct: askGrounding(res),
    toolSteps: 1,
    distinctTools: 1,
    promptTokens: res.usage?.promptTokens ?? 0,
    completionTokens: res.usage?.completionTokens ?? 0,
  };
}

function liveModelId(): string | null {
  return resolveHostedCredentials()?.model ?? null;
}

function failedTranscript(
  task: AgenticTask,
  error: unknown,
  durationMs: number,
): AgenticTranscript {
  return {
    taskId: task.id,
    engine: "error",
    modelId: null,
    text: "",
    citations: [],
    groundingRatePct: null,
    toolSteps: 0,
    distinctTools: 0,
    promptTokens: 0,
    completionTokens: 0,
    costUsd: null,
    durationMs,
    error: error instanceof Error ? error.message : String(error),
  };
}

export async function runAgenticTask(
  task: AgenticTask,
  mode: AgenticRunMode,
): Promise<AgenticTranscript> {
  const started = performance.now();
  try {
    const out = task.kind === "ask" ? await runAsk(task, mode) : await runIcReview(task, mode);
    return {
      taskId: task.id,
      ...out,
      costUsd: costOf(out.modelId, out.promptTokens, out.completionTokens),
      durationMs: Math.round(performance.now() - started),
    };
  } catch (error) {
    return failedTranscript(task, error, Math.round(performance.now() - started));
  }
}

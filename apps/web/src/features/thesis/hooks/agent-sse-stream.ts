"use client";

import {
  type AgentBriefing,
  type AgentPartialSynthesis,
  type AgentStreamEvent,
  AgentStreamEventSchema,
  type AgentTraceStep,
} from "@kanon/core";
import { toast } from "sonner";
import { buildByokHeaders, buildMarketHeaders } from "@/shared/lib/client-provider-storage";
import { kanonStream } from "@/shared/lib/kanon-fetch";

export interface AgentEventSetters {
  setTraces: React.Dispatch<React.SetStateAction<AgentTraceStep[]>>;
  setPartial: React.Dispatch<React.SetStateAction<AgentPartialSynthesis | null>>;
  setBriefing: React.Dispatch<React.SetStateAction<AgentBriefing | null>>;
  setRunId: React.Dispatch<React.SetStateAction<string | null>>;
}

export interface AgentRunSnapshot {
  runId: string | null;
  traces: AgentTraceStep[];
  briefing: AgentBriefing | null;
  appliedIds: string[];
}

export function clearAgentView(
  setters: AgentEventSetters,
  setAppliedIds: React.Dispatch<React.SetStateAction<string[]>>,
) {
  setters.setRunId(null);
  setters.setTraces([]);
  setters.setPartial(null);
  setters.setBriefing(null);
  setAppliedIds([]);
}

export function restoreAgentSnapshot(
  snap: AgentRunSnapshot | null,
  setters: AgentEventSetters,
  setAppliedIds: React.Dispatch<React.SetStateAction<string[]>>,
) {
  if (!snap) return;
  setters.setRunId(snap.runId);
  setters.setTraces(snap.traces);
  setters.setBriefing(snap.briefing);
  setters.setPartial(null);
  setAppliedIds(snap.appliedIds);
}

function upsertTrace(list: AgentTraceStep[], next: AgentTraceStep): AgentTraceStep[] {
  const idx = list.findIndex((item) => item.stepIndex === next.stepIndex);
  if (idx === -1) return [...list, next];
  const copy = [...list];
  copy[idx] = next;
  return copy;
}

function dispatchAgentEvent(evt: AgentStreamEvent, setters: AgentEventSetters) {
  if (evt.type === "trace_start") {
    setters.setTraces((prev) =>
      upsertTrace(prev, {
        stepIndex: evt.stepIndex,
        toolName: evt.toolName,
        label: evt.label,
        status: "running",
        durationMs: 0,
        finding: "",
        citation: "",
      }),
    );
    return;
  }
  if (evt.type === "trace_done") {
    setters.setTraces((prev) => upsertTrace(prev, evt.trace));
    return;
  }
  if (evt.type === "synthesis_partial") {
    setters.setPartial(evt.partial);
    return;
  }
  if (evt.type === "briefing_ready") {
    setters.setPartial(null);
    setters.setBriefing(evt.briefing);
    setters.setRunId(evt.runId ?? null);
    return;
  }
  if (evt.type === "error") toast.error(evt.message);
}

export interface AgentStreamOutcome {
  ok: boolean;
  error?: string;
}

export async function fetchAgentSse(
  thesisId: string,
  signal: AbortSignal,
  setters: AgentEventSetters,
): Promise<AgentStreamOutcome> {
  let outcome: AgentStreamEvent["type"] | undefined;
  let eventError: string | undefined;
  let parseError: string | undefined;
  const error = await kanonStream("/api/ai/agent", AgentStreamEventSchema, {
    signal,
    body: { thesisId },
    headers: { ...buildByokHeaders(), ...buildMarketHeaders() },
    onParseError(err) {
      parseError = `事件格式校验失败（${err}）`;
    },
    onEvent(evt) {
      if (signal.aborted) return "stop";
      dispatchAgentEvent(evt, setters);
      if (evt.type === "error") eventError = evt.message;
      if (evt.type === "briefing_ready" || evt.type === "error") {
        outcome = evt.type;
        return "stop";
      }
      return undefined;
    },
  });
  if (outcome === "briefing_ready") return { ok: true };
  if (signal.aborted) return { ok: false };
  const message = eventError ?? error ?? parseError ?? "投研 Agent 连接中断，请重试";
  if (!eventError) toast.error(message);
  return { ok: false, error: message };
}

export async function runAgentStream(p: {
  thesisId: string;
  signal: AbortSignal;
  setters: AgentEventSetters;
  onSuccess: () => void;
  onFailure: (msg: string, showToast: boolean) => void;
}) {
  try {
    const outcome = await fetchAgentSse(p.thesisId, p.signal, p.setters);
    if (outcome.ok) return p.onSuccess();
    if (!p.signal.aborted) p.onFailure(outcome.error ?? "投研 Agent 运行中断，请重试", false);
  } catch (err) {
    if (err instanceof DOMException && err.name === "AbortError") return;
    p.onFailure("投研 Agent 连接中断，请重试", true);
  }
}

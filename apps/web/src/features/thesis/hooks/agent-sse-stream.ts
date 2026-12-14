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

export async function fetchAgentSse(
  thesisId: string,
  signal: AbortSignal,
  setters: AgentEventSetters,
): Promise<boolean> {
  let outcome: AgentStreamEvent["type"] | undefined;
  const error = await kanonStream("/api/ai/agent", AgentStreamEventSchema, {
    signal,
    body: { thesisId },
    headers: { ...buildByokHeaders(), ...buildMarketHeaders() },
    onEvent(evt) {
      if (signal.aborted) return "stop";
      dispatchAgentEvent(evt, setters);
      if (evt.type === "briefing_ready" || evt.type === "error") {
        outcome = evt.type;
        return "stop";
      }
      return undefined;
    },
  });
  if (!outcome && !signal.aborted) toast.error(error ?? "投研 Agent 连接中断，请重试");
  return outcome === "briefing_ready";
}

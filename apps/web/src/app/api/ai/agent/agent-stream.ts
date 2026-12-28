import { streamResearchAgent } from "@kanon/ai";
import { repriceValuationSummary } from "@kanon/core";
import { saveAgentRun } from "@kanon/core/db";
import { resolveRequestId } from "../../_lib/http";
import { logStructuredApiEvent } from "../../_lib/logger";
import { loadExternalSources } from "../../_lib/mcp/connection-service";
import { type AgentStreamParams, loadAgentEvidence } from "../../_lib/research/agent-evidence";

const AGENT_STREAM_TIMEOUT_MS = 55_000;

export const SSE_HEADERS = {
  "Content-Type": "text/event-stream; charset=utf-8",
  "Cache-Control": "no-cache, no-transform",
  Connection: "keep-alive",
} as const;

export interface AgentMeter {
  engine?: string;
  usage?: { promptTokens: number; completionTokens: number };
}

async function pumpAgentEvents(
  params: AgentStreamParams,
  signal: AbortSignal,
  enqueue: (chunk: string) => void,
  meter: AgentMeter,
) {
  enqueue(": connected\n\n");
  const [evidence, externalSources] = await Promise.all([
    loadAgentEvidence(params),
    loadExternalSources(params.withDb, params.userId),
  ]);
  if (signal.aborted) return;
  const valuation = repriceValuationSummary(
    params.thesis.valuation,
    evidence.marketQuote?.effectivePrice,
  );
  for await (const event of streamResearchAgent({
    thesis: { ...params.thesis, currentPrice: valuation.currentPrice, valuation },
    ...evidence,
    externalSources,
    sourceText: params.sourceText,
    byok: params.byok,
    abortSignal: signal,
    onUsage: (usage) => {
      meter.usage = usage;
    },
  })) {
    if (signal.aborted) break;
    if (event.type === "briefing_ready") {
      const briefing = { ...event.briefing, priceBasis: valuation.currentPrice };
      meter.engine = briefing.engine;
      const saved = await params.withDb(async (tx) => {
        return saveAgentRun(tx, {
          thesisId: params.thesis.id,
          engine: briefing.engine,
          fallbackReason: briefing.fallbackReason ?? null,
          briefing,
        });
      });
      enqueue(`data: ${JSON.stringify({ ...event, briefing, runId: saved.id })}\n\n`);
      continue;
    }
    enqueue(`data: ${JSON.stringify(event)}\n\n`);
  }
}

function closeControllerSafely(controller: ReadableStreamDefaultController<Uint8Array>) {
  try {
    controller.close();
  } catch (closeErr) {
    void closeErr;
  }
}

async function runAgentStreamSession(params: {
  streamParams: AgentStreamParams;
  signal: AbortSignal;
  enqueue: (chunk: string) => void;
}) {
  const meter: AgentMeter = {};
  try {
    await pumpAgentEvents(params.streamParams, params.signal, params.enqueue, meter);
  } catch (err) {
    logStructuredApiEvent({
      level: "error",
      requestId: resolveRequestId(),
      route: "/api/ai/agent",
      status: 500,
      durationMs: 0,
      code: "AGENT_STREAM_FAILED",
      userId: params.streamParams.userId,
      message: err instanceof Error ? err.message : String(err),
    });
    params.enqueue(
      `data: ${JSON.stringify({ type: "error", message: "投研 Agent 执行超时或异常，请稍后重试。" })}\n\n`,
    );
  }
  return meter;
}

export function createAgentSseStream(
  params: AgentStreamParams,
  onComplete: (meter: AgentMeter) => Promise<void>,
) {
  const encoder = new TextEncoder();
  const streamAbort = new AbortController();
  let closed = false;
  let pingTimer: ReturnType<typeof setInterval> | null = null;
  const cleanup = () => {
    closed = true;
    if (pingTimer) clearInterval(pingTimer);
    pingTimer = null;
  };
  return new ReadableStream<Uint8Array>({
    async start(controller) {
      const enqueue = (chunk: string) => {
        if (closed || streamAbort.signal.aborted) return;
        try {
          controller.enqueue(encoder.encode(chunk));
        } catch {
          closed = true;
        }
      };
      pingTimer = setInterval(() => enqueue(": ping\n\n"), 10_000);
      const signal = AbortSignal.any([
        params.request.signal,
        streamAbort.signal,
        AbortSignal.timeout(AGENT_STREAM_TIMEOUT_MS),
      ]);
      const meter = await runAgentStreamSession({ streamParams: params, signal, enqueue });
      const alreadyClosed = closed;
      cleanup();
      if (!alreadyClosed) closeControllerSafely(controller);
      await onComplete(meter);
    },
    cancel() {
      streamAbort.abort();
      cleanup();
    },
  });
}

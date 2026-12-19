import { consumePersistentRateLimit, type KanonDb } from "@kanon/core/db";
import { withSystemDb } from "../db-context";
import { generateRequestId, logStructuredApiEvent } from "../logger";
import { acquireSlotOrThrow, createMemoryWindowLimiter } from "./slot-acquirer";

function waitMsWithSignal(ms: number, signal?: AbortSignal): Promise<void> {
  if (!signal) return new Promise((resolve) => setTimeout(resolve, ms));
  if (signal.aborted) return Promise.reject(signal.reason ?? new Error("Aborted"));
  return new Promise((resolve, reject) => {
    const onAbort = () => {
      clearTimeout(timer);
      reject(signal.reason ?? new Error("Aborted"));
    };
    const timer = setTimeout(() => {
      signal.removeEventListener("abort", onAbort);
      resolve();
    }, ms);
    signal.addEventListener("abort", onAbort, { once: true });
  });
}

const secFallbackLimiter = createMemoryWindowLimiter();

function logSecSlotEvent(code: string, message: string) {
  logStructuredApiEvent({
    level: code === "SEC_RATE_SLOT_EXHAUSTED" ? "warn" : "error",
    requestId: generateRequestId(),
    route: "sec:global-slot",
    status: code === "SEC_RATE_SLOT_EXHAUSTED" ? 429 : 503,
    durationMs: 0,
    code,
    message,
  });
}

export async function acquireSecGlobalSlot(
  signal?: AbortSignal,
  dbOverride?: KanonDb,
  maxPerSec = 8,
): Promise<void> {
  const consumeArgs = { bucketKey: "sec:global", maxRequests: maxPerSec, windowMs: 1000 };
  await acquireSlotOrThrow({
    signal,
    consume: async () => {
      const res = dbOverride
        ? await consumePersistentRateLimit(dbOverride, consumeArgs)
        : await withSystemDb("rate_limit", (tx) => consumePersistentRateLimit(tx, consumeArgs));
      return res.allowed;
    },
    consumeFallback: () => secFallbackLimiter.consume("sec:global", maxPerSec, 1000),
    onStoreError: (err) =>
      logSecSlotEvent(
        "SEC_RATE_STORE_FAILED",
        err instanceof Error ? `${err.name}: ${err.message}` : String(err),
      ),
    onExhausted: (attempts) =>
      logSecSlotEvent("SEC_RATE_SLOT_EXHAUSTED", `no SEC slot after ${attempts} attempts`),
    wait: () => {
      const jitterMs = Math.floor(Math.random() * 120);
      return waitMsWithSignal(Math.max(25, 1000 - (Date.now() % 1000) + 15 + jitterMs), signal);
    },
  });
}

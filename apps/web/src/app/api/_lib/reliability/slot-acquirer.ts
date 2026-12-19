export class SlotExhaustedError extends Error {
  readonly code = "SEC_RATE_SLOT_EXHAUSTED";

  constructor(message: string) {
    super(message);
    this.name = "SlotExhaustedError";
  }
}

export const SEC_SLOT_EXHAUSTED_MESSAGE = "SEC 访问频率已达上限，本次请求已延后，请稍后重试。";

export interface SlotAcquireDeps {
  consume: () => Promise<boolean>;
  consumeFallback: () => boolean;
  wait: (attempt: number) => Promise<void>;
  onStoreError: (err: unknown) => void;
  onExhausted: (attempts: number) => void;
  signal?: AbortSignal;
  attempts?: number;
}

async function consumeOnce(deps: SlotAcquireDeps): Promise<boolean> {
  try {
    return await deps.consume();
  } catch (err) {
    deps.onStoreError(err);
    return deps.consumeFallback();
  }
}

export async function acquireSlotOrThrow(deps: SlotAcquireDeps): Promise<void> {
  const attempts = deps.attempts ?? 6;
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    if (deps.signal?.aborted) throw deps.signal.reason ?? new Error("Aborted");
    if (await consumeOnce(deps)) return;
    if (attempt < attempts - 1) await deps.wait(attempt);
  }
  deps.onExhausted(attempts);
  throw new SlotExhaustedError(SEC_SLOT_EXHAUSTED_MESSAGE);
}

export interface MemoryWindowLimiter {
  consume(key: string, maxRequests: number, windowMs: number): boolean;
}

export function createMemoryWindowLimiter(now: () => number = Date.now): MemoryWindowLimiter {
  const windows = new Map<string, { count: number; resetAt: number }>();
  return {
    consume(key, maxRequests, windowMs) {
      const at = now();
      const current = windows.get(key);
      if (!current || current.resetAt <= at) {
        windows.set(key, { count: 1, resetAt: at + windowMs });
        return true;
      }
      if (current.count >= maxRequests) return false;
      current.count += 1;
      return true;
    },
  };
}

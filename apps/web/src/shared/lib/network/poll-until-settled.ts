export const PENDING_POLL_INTERVAL_MS = 1500;
export const PENDING_POLL_MAX_ATTEMPTS = 8;

export type PollOutcome<T> =
  | { kind: "settled"; value: T }
  | { kind: "timeout"; value: T }
  | { kind: "failed"; error: string };

interface PollOptions<T> {
  fetchOnce: () => Promise<{ ok: true; data: T } | { ok: false; error: string }>;
  isPending: (value: T) => boolean;
  signal?: AbortSignal;
  intervalMs?: number;
  maxAttempts?: number;
  sleep?: (ms: number, signal?: AbortSignal) => Promise<void>;
  onProgress?: (value: T) => void;
}

async function pollOnce<T>(
  options: PollOptions<T>,
  attempt: number,
): Promise<PollOutcome<T> | "continue" | null> {
  const res = await options.fetchOnce();
  if (options.signal?.aborted) return null;
  if (!res.ok) return { kind: "failed", error: res.error };
  options.onProgress?.(res.data);
  if (!options.isPending(res.data)) return { kind: "settled", value: res.data };
  if (attempt >= (options.maxAttempts ?? PENDING_POLL_MAX_ATTEMPTS)) {
    return { kind: "timeout", value: res.data };
  }
  return "continue";
}

export async function pollUntilSettled<T>(options: PollOptions<T>): Promise<PollOutcome<T> | null> {
  const sleep = options.sleep ?? sleepWithSignal;
  for (let attempt = 0; ; attempt += 1) {
    const step = await pollOnce(options, attempt);
    if (step !== "continue") return step;
    await sleep(options.intervalMs ?? PENDING_POLL_INTERVAL_MS, options.signal).catch(() => {});
    if (options.signal?.aborted) return null;
  }
}

function sleepWithSignal(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve) => {
    const timer = setTimeout(resolve, ms);
    signal?.addEventListener(
      "abort",
      () => {
        clearTimeout(timer);
        resolve();
      },
      { once: true },
    );
  });
}

export function describePendingTimeout(subject: string, retryLabel = "重试"): string {
  const seconds = Math.round((PENDING_POLL_INTERVAL_MS * PENDING_POLL_MAX_ATTEMPTS) / 1000);
  return `${subject}仍在后台处理（已等待约 ${seconds} 秒）。可稍后点「${retryLabel}」再取一次。`;
}

export type SaveFailureReason =
  | "offline"
  | "network"
  | "timeout"
  | "conflict"
  | "rate_limited"
  | "unauthorized"
  | "rejected"
  | "server";

export interface SaveFailure {
  ok: false;
  reason: SaveFailureReason;
  message: string;
  retryAfterSec?: number;
}

export type SaveOutcome = boolean | undefined | SaveFailure;

export const SAVE_FAILURE_LABEL: Record<SaveFailureReason, string> = {
  offline: "离线待重试",
  network: "网络中断",
  timeout: "保存超时",
  conflict: "版本冲突",
  rate_limited: "请求过多",
  unauthorized: "登录过期",
  rejected: "保存被拒",
  server: "服务异常",
};

export const RETRY_ON_RECONNECT: ReadonlySet<SaveFailureReason> = new Set([
  "offline",
  "network",
  "timeout",
]);

export function isSaveFailure(value: unknown): value is SaveFailure {
  return (
    typeof value === "object" &&
    value !== null &&
    (value as { ok?: unknown }).ok === false &&
    typeof (value as { reason?: unknown }).reason === "string"
  );
}

function isOffline(): boolean {
  return typeof navigator !== "undefined" && navigator.onLine === false;
}

export function classifyFetchFailure(res: {
  status: number;
  code?: string;
  error: string;
  retryAfterSec?: number;
}): SaveFailure {
  const base = { ok: false as const, message: res.error, retryAfterSec: res.retryAfterSec };
  if (res.code === "OFFLINE" || (res.status === 0 && isOffline())) {
    return { ...base, reason: "offline" };
  }
  if (res.status === 408 || res.code === "TIMEOUT") return { ...base, reason: "timeout" };
  if (res.status === 0) return { ...base, reason: "network" };
  if (res.status === 409) return { ...base, reason: "conflict" };
  if (res.status === 429) return { ...base, reason: "rate_limited" };
  if (res.status === 401) return { ...base, reason: "unauthorized" };
  if (res.status >= 500) return { ...base, reason: "server" };
  return { ...base, reason: "rejected" };
}

export function classifyThrownSave(err: unknown): SaveFailure {
  void err;
  if (isOffline())
    return { ok: false, reason: "offline", message: "当前离线，联网后会自动重试保存" };
  return { ok: false, reason: "network", message: "保存时网络中断，请重试" };
}

export function describeSaveFailure(failure: SaveFailure | null): string | null {
  if (!failure) return null;
  const wait = failure.retryAfterSec ? `（约 ${failure.retryAfterSec} 秒后可重试）` : "";
  return `${SAVE_FAILURE_LABEL[failure.reason]}：${failure.message}${wait}`;
}

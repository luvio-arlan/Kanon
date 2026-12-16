import {
  type BacktestRun,
  BacktestRunListSchema,
  type BacktestRunRequest,
  BacktestRunSchema,
} from "@kanon/core";
import { kanonFetch } from "@/shared/lib/kanon-fetch";

export function runBacktest(request: BacktestRunRequest, signal?: AbortSignal) {
  return kanonFetch<BacktestRun>("/api/lab/backtests", BacktestRunSchema, {
    method: "POST",
    body: request,
    signal,
    timeoutMs: 60_000,
    fallbackError: "回测失败，请重试",
  });
}

export function listBacktestRuns(signal?: AbortSignal) {
  return kanonFetch("/api/lab/backtests", BacktestRunListSchema, {
    signal,
    timeoutMs: 15000,
    fallbackError: "无法读取回测记录",
  });
}

export function getBacktestRun(id: string, signal?: AbortSignal) {
  return kanonFetch<BacktestRun>(
    `/api/lab/backtests/${encodeURIComponent(id)}`,
    BacktestRunSchema,
    {
      signal,
      timeoutMs: 15000,
      fallbackError: "无法读取回测记录",
    },
  );
}

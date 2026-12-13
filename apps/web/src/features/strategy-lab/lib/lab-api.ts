import {
  type BacktestRun,
  BacktestRunListSchema,
  type BacktestRunRequest,
  BacktestRunSchema,
} from "@kanon/core";
import { kanonFetch } from "@/shared/lib/kanon-fetch";

export function runBacktest(request: BacktestRunRequest) {
  return kanonFetch<BacktestRun>("/api/lab/backtests", BacktestRunSchema, {
    method: "POST",
    body: request,
    timeoutMs: 60_000,
    fallbackError: "回测失败，请重试",
  });
}

export function listBacktestRuns() {
  return kanonFetch("/api/lab/backtests", BacktestRunListSchema, {
    timeoutMs: 15000,
    fallbackError: "无法读取回测记录",
  });
}

export function getBacktestRun(id: string) {
  return kanonFetch<BacktestRun>(
    `/api/lab/backtests/${encodeURIComponent(id)}`,
    BacktestRunSchema,
    {
      timeoutMs: 15000,
      fallbackError: "无法读取回测记录",
    },
  );
}

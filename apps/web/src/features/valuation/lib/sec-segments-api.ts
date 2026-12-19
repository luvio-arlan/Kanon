import { SegmentsResponseSchema } from "@kanon/core";
import { kanonFetch } from "@/shared/lib/kanon-fetch";
import { pollUntilSettled } from "@/shared/lib/network/poll-until-settled";

function segmentsBase(ticker: string) {
  return `/api/sec/${encodeURIComponent(ticker)}/segments`;
}

function fetchCurrentSegments(ticker: string) {
  return kanonFetch(`${segmentsBase(ticker)}?axis=business`, SegmentsResponseSchema, {
    fallbackError: "加载 SEC 分部失败",
  });
}

export async function requestSegments(ticker: string, refresh: boolean) {
  if (!refresh) return fetchCurrentSegments(ticker);
  const first = await kanonFetch(segmentsBase(ticker), SegmentsResponseSchema, {
    method: "POST",
    body: { op: "refresh" },
    fallbackError: "刷新 SEC 分部失败",
  });
  if (!first.ok || first.data.status !== "pending") return first;
  const outcome = await pollUntilSettled({
    fetchOnce: () => fetchCurrentSegments(ticker),
    isPending: (value) => value.status === "pending",
  });
  if (!outcome || outcome.kind === "failed") {
    return { ok: false as const, error: outcome?.error ?? "加载 SEC 分部失败" };
  }
  return { ok: true as const, data: outcome.value };
}

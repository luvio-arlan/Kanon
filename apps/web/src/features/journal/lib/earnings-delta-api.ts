import {
  EarningsDeltaListResponseSchema,
  EarningsDeltaMutationResponseSchema,
  type EarningsDeltaOpenOrUpdateInput,
  type EarningsDeltaRecord,
  type EarningsDeltaSignInput,
} from "@kanon/core";
import { kanonFetch } from "@/shared/lib/kanon-fetch";

export function createClientIdempotencyKey(prefix: string): string {
  const cleanPrefix = prefix.replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 24) || "ed";
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `${cleanPrefix}_${crypto.randomUUID()}`;
  }
  const ts = Date.now().toString(36);
  const rand = Math.random().toString(36).slice(2, 12);
  return `${cleanPrefix}_${ts}_${rand}`;
}

export async function apiListEarningsDeltas(
  thesisId: string,
): Promise<{ ok: true; deltas: EarningsDeltaRecord[] } | { ok: false; error: string }> {
  const res = await kanonFetch(
    `/api/theses/${thesisId}/earnings-delta`,
    EarningsDeltaListResponseSchema,
    { fallbackError: "加载财报变更单失败" },
  );
  if (!res.ok) return { ok: false, error: res.error };
  return { ok: true, deltas: res.data.deltas };
}

export async function apiOpenOrUpdateEarningsDelta(
  thesisId: string,
  input: EarningsDeltaOpenOrUpdateInput,
): Promise<
  { ok: true; delta: EarningsDeltaRecord; idempotentReplay: boolean } | { ok: false; error: string }
> {
  const res = await kanonFetch(
    `/api/theses/${thesisId}/earnings-delta`,
    EarningsDeltaMutationResponseSchema,
    {
      method: "POST",
      body: input,
      fallbackError: "保存财报变更单失败",
    },
  );
  if (!res.ok) return { ok: false, error: res.error };
  return { ok: true, delta: res.data.delta, idempotentReplay: res.data.idempotentReplay };
}

export async function apiSignEarningsDelta(
  thesisId: string,
  input: EarningsDeltaSignInput,
): Promise<
  { ok: true; delta: EarningsDeltaRecord; idempotentReplay: boolean } | { ok: false; error: string }
> {
  const res = await kanonFetch(
    `/api/theses/${thesisId}/earnings-delta`,
    EarningsDeltaMutationResponseSchema,
    {
      method: "POST",
      body: input,
      fallbackError: "变更单签字失败",
    },
  );
  if (!res.ok) return { ok: false, error: res.error };
  return { ok: true, delta: res.data.delta, idempotentReplay: res.data.idempotentReplay };
}

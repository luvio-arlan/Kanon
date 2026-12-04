import {
  type IntakeListResponse,
  IntakeListResponseSchema,
  type IntakePostRequest,
} from "@kanon/core";
import { kanonFetch } from "@/shared/lib/kanon-fetch";

export async function apiListIntake(
  thesisId: string,
  signal?: AbortSignal,
  documentId?: string,
): Promise<{ ok: true; data: IntakeListResponse } | { ok: false; error: string }> {
  const qs = documentId ? `?documentId=${encodeURIComponent(documentId)}` : "";
  const res = await kanonFetch(
    `/api/theses/${encodeURIComponent(thesisId)}/intake${qs}`,
    IntakeListResponseSchema,
    { signal, fallbackError: "加载文档核验记录失败" },
  );
  return res.ok ? { ok: true, data: res.data } : { ok: false, error: res.error };
}

export async function apiPostIntake(
  thesisId: string,
  body: IntakePostRequest,
): Promise<{ ok: true; data: IntakeListResponse } | { ok: false; error: string }> {
  const res = await kanonFetch(
    `/api/theses/${encodeURIComponent(thesisId)}/intake`,
    IntakeListResponseSchema,
    { method: "POST", body, fallbackError: "文档核验操作失败" },
  );
  return res.ok ? { ok: true, data: res.data } : { ok: false, error: res.error };
}

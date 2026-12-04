import {
  type IntakeAdoptTarget,
  type IntakeListResponse,
  IntakeListResponseSchema,
  type IntakePostRequest,
  type ResearchNote,
  ResearchNoteSchema,
  type SecSnapshot,
  SecSnapshotSchema,
} from "@kanon/core";
import { z } from "zod";
import { kanonFetch } from "@/shared/lib/kanon-fetch";

const NotesListResponseSchema = z.object({ notes: z.array(ResearchNoteSchema) });
const SecSnapshotReadResponseSchema = z.object({ snapshot: SecSnapshotSchema.nullable() });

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

export async function refreshStepThreeAfterIntakeAdopt(params: {
  target: IntakeAdoptTarget;
  thesisId: string;
  ticker: string;
  onResearchNotesChange?: (next: ResearchNote[]) => void;
  onSecSnapshotSaved?: (next: SecSnapshot) => void;
}): Promise<void> {
  if (params.target === "research_note" && params.onResearchNotesChange) {
    const res = await kanonFetch(
      `/api/theses/${encodeURIComponent(params.thesisId)}/notes`,
      NotesListResponseSchema,
      { fallbackError: "刷新研究纪要失败" },
    );
    if (res.ok) params.onResearchNotesChange(res.data.notes);
    return;
  }
  if (params.target === "manual_financial" && params.onSecSnapshotSaved) {
    const res = await kanonFetch(
      `/api/sec/${encodeURIComponent(params.ticker)}`,
      SecSnapshotReadResponseSchema,
      { fallbackError: "刷新财务快照失败" },
    );
    if (res.ok && res.data.snapshot) params.onSecSnapshotSaved(res.data.snapshot);
  }
}

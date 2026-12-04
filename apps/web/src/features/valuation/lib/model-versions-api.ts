import {
  type LiveModelDriverInputs,
  ModelVersionSaveResponseSchema,
  ModelVersionsListResponseSchema,
} from "@kanon/core";
import { kanonFetch } from "@/shared/lib/kanon-fetch";

export interface SavedModelVersion {
  id: string;
  versionNum: number;
  label: string;
  createdAt: string;
  outputs: Record<string, unknown>;
  modelKind?: string;
  inputs?: Record<string, unknown>;
  notes?: string;
}

export async function apiListModelVersions(thesisId: string): Promise<SavedModelVersion[]> {
  const res = await kanonFetch(
    `/api/theses/${thesisId}/model-versions`,
    ModelVersionsListResponseSchema,
  );
  return res.ok ? res.data.versions : [];
}

export async function apiSaveModelVersion(
  thesisId: string,
  payload: {
    label: string;
    modelKind: string;
    liveInputs?: LiveModelDriverInputs;
    inputs?: Record<string, unknown>;
    outputs?: Record<string, unknown>;
    notes?: string;
  },
): Promise<{ ok: true; version: SavedModelVersion } | { ok: false; error: string }> {
  const res = await kanonFetch(
    `/api/theses/${thesisId}/model-versions`,
    ModelVersionSaveResponseSchema.extend({
      version: ModelVersionsListResponseSchema.shape.versions.element,
    }),
    { method: "POST", body: payload },
  );
  return res.ok ? { ok: true, version: res.data.version } : res;
}

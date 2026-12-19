import type { ThesisDetail, ThesisRevision, UpdateThesisStepInput } from "@kanon/core";
import { toast } from "sonner";
import type { SaveOutcome } from "@/shared/lib/network/save-failure";
import { apiGetThesis, apiPatchStep, type ThesisMutationResult } from "./canvas-api";

export interface SerializedPatchDeps {
  thesisId: string;
  latestUpdatedAtRef: React.MutableRefObject<string>;
  patchChainRef: React.MutableRefObject<Promise<void>>;
  withFlag: <T>(key: "saving" | "deleting" | "secSyncing", task: () => Promise<T>) => Promise<T>;
  applyMutation: (res: ThesisMutationResult | null) => void;
  setThesis: React.Dispatch<React.SetStateAction<ThesisDetail>>;
  setRevisions: React.Dispatch<React.SetStateAction<ThesisRevision[]>>;
}

async function offerConflictRetry(
  deps: SerializedPatchDeps,
  error: string,
  href: string,
  onForceLocal: () => void,
) {
  const previous = deps.latestUpdatedAtRef.current;
  const fresh = await apiGetThesis(deps.thesisId);
  if (!fresh || fresh.thesis.updatedAt === previous || location.href !== href) {
    toast.error(error);
    return;
  }
  toast.warning("远端已有更新，是否用本地草稿覆盖当前步骤？", {
    id: `thesis-conflict:${deps.thesisId}`,
    action: {
      label: "用本地覆盖",
      onClick: () => {
        if (deps.latestUpdatedAtRef.current !== previous || location.href !== href) return;
        deps.latestUpdatedAtRef.current = fresh.thesis.updatedAt;
        onForceLocal();
      },
    },
    cancel: {
      label: "采用远端",
      onClick: () => {
        if (deps.latestUpdatedAtRef.current !== previous || location.href !== href) return;
        deps.latestUpdatedAtRef.current = fresh.thesis.updatedAt;
        deps.setThesis(fresh.thesis);
        if (fresh.revisions) deps.setRevisions(fresh.revisions);
      },
    },
  });
}

export function createSerializedPatchStep(deps: SerializedPatchDeps) {
  const enqueue = (
    payload: UpdateThesisStepInput,
    okMessage?: string,
    options?: { silent?: boolean },
  ) => {
    const task = deps.patchChainRef.current.then(() => execute(payload, okMessage, options));
    deps.patchChainRef.current = task.then(
      () => undefined,
      () => undefined,
    );
    return task;
  };
  const execute = async (
    payload: UpdateThesisStepInput,
    okMessage?: string,
    options?: { silent?: boolean },
  ): Promise<SaveOutcome> => {
    const href = location.href;
    const run = () =>
      apiPatchStep(deps.thesisId, payload, okMessage, {
        ...options,
        expectedUpdatedAt: deps.latestUpdatedAtRef.current,
      });
    const out = options?.silent ? await run() : await deps.withFlag("saving", run);
    if (out.kind === "conflict") {
      await offerConflictRetry(deps, out.error, href, () => {
        void enqueue(payload, okMessage ?? "已用本地草稿覆盖", { silent: false });
      });
      return { ok: false, reason: "conflict", message: out.error };
    }
    if (out.kind === "error") return out.failure;
    deps.applyMutation({ thesis: out.thesis, revisions: out.revisions });
    return true;
  };
  return enqueue;
}

"use client";

import type {
  IntakeAdoptTarget,
  IntakeCandidate,
  IntakeDocument,
  IntakeListResponse,
  IntakePostRequest,
} from "@kanon/core";
import { Button, Card } from "@kanon/ui";
import { IconPlus } from "@tabler/icons-react";
import { type Dispatch, type SetStateAction, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { apiListIntake, apiPostIntake } from "../../lib/intake-api";
import { IntakeAdoptColumn, IntakeCandidatesColumn, IntakeSourceColumn } from "./intake-columns";
import { type IntakeExtractPayload, IntakeUploadBar } from "./intake-upload-bar";

interface IntakeState {
  documents: IntakeDocument[];
  candidates: IntakeCandidate[];
  activeDocId: string | null;
  selectedCandId: string | null;
  loading: boolean;
  loadError: string | null;
  busy: boolean;
}

const INITIAL_STATE: IntakeState = {
  documents: [],
  candidates: [],
  activeDocId: null,
  selectedCandId: null,
  loading: true,
  loadError: null,
  busy: false,
};

function mergeIntakeData(
  prev: IntakeState,
  data: IntakeListResponse,
  preferredDocId?: string,
): IntakeState {
  const nextDocId =
    data.createdDocumentId ?? preferredDocId ?? prev.activeDocId ?? data.documents[0]?.id ?? null;
  const resetCand = Boolean(data.createdDocumentId || preferredDocId);
  const firstCand = resetCand
    ? (data.candidates.find((c) => c.documentId === nextDocId)?.id ?? null)
    : prev.selectedCandId;
  return {
    ...prev,
    documents: data.documents,
    candidates: data.candidates,
    activeDocId: nextDocId,
    selectedCandId: firstCand,
    loading: false,
    loadError: null,
    busy: false,
  };
}

function useIntakeInitialLoad(
  thesisId: string,
  thesisRef: { current: string },
  genRef: { current: number },
  setState: Dispatch<SetStateAction<IntakeState>>,
) {
  useEffect(() => {
    const ctrl = new AbortController();
    const seq = ++genRef.current;
    setState(INITIAL_STATE);
    void apiListIntake(thesisId, ctrl.signal).then((res) => {
      if (ctrl.signal.aborted || seq !== genRef.current || thesisRef.current !== thesisId) return;
      setState((prev) =>
        res.ok
          ? mergeIntakeData(prev, res.data)
          : { ...prev, loading: false, loadError: res.error },
      );
    });
    return () => ctrl.abort();
  }, [thesisId, thesisRef, genRef, setState]);
}

function useDocumentIntake(thesisId: string, onAdopted?: (target: IntakeAdoptTarget) => void) {
  const [state, setState] = useState<IntakeState>(INITIAL_STATE);
  const [target, setTarget] = useState<IntakeAdoptTarget>("research_note");
  const [uploadOpen, setUploadOpen] = useState(false);
  const thesisRef = useRef(thesisId);
  const genRef = useRef(0);
  thesisRef.current = thesisId;
  useIntakeInitialLoad(thesisId, thesisRef, genRef, setState);

  const selectDocument = (docId: string) => {
    const seq = ++genRef.current;
    setState((prev) => ({ ...prev, activeDocId: docId, selectedCandId: null }));
    void apiListIntake(thesisId, undefined, docId).then((res) => {
      if (seq !== genRef.current || thesisRef.current !== thesisId || !res.ok) return;
      setState((prev) => mergeIntakeData(prev, res.data, docId));
    });
  };
  const runOp = async (body: IntakePostRequest, fallbackToast: string): Promise<boolean> => {
    const seq = ++genRef.current;
    setState((prev) => ({ ...prev, busy: true }));
    const res = await apiPostIntake(thesisId, body);
    if (seq !== genRef.current || thesisRef.current !== thesisId) return false;
    if (!res.ok) {
      setState((prev) => ({ ...prev, busy: false }));
      toast.error(res.error);
      return false;
    }
    setState((prev) => mergeIntakeData(prev, res.data));
    if (res.data.notice) toast.warning(res.data.notice);
    else toast.success(fallbackToast);
    if (body.op === "adopt") onAdopted?.(body.target);
    return true;
  };
  const onExtract = async (payload: IntakeExtractPayload) => {
    const ok = await runOp({ op: "extract", ...payload }, "已解析文档候选");
    if (ok) setUploadOpen(false);
    return ok;
  };
  return {
    state,
    setState,
    runOp,
    selectDocument,
    target,
    setTarget,
    uploadOpen,
    setUploadOpen,
    onExtract,
  };
}

function IntakeSectionHeader(p: {
  docCount: number;
  candCount: number;
  uploadOpen: boolean;
  onToggleUpload: () => void;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-hairline px-6 py-4 @md:px-7">
      <div className="flex items-center gap-2.5">
        <h3 className="text-reading font-semibold tracking-tight text-ink-primary">文档核验</h3>
        <span className="font-figure text-xs text-ink-muted tabular-nums">
          {p.docCount} 份 · {p.candCount} 候选
        </span>
      </div>
      <Button
        variant="outline"
        size="xs"
        aria-expanded={p.uploadOpen}
        aria-controls="kanon-intake-upload-bar"
        onClick={p.onToggleUpload}
      >
        <IconPlus size={13} stroke={1.5} />
        <span>{p.uploadOpen ? "收起" : "导入文档"}</span>
      </Button>
    </div>
  );
}

function IntakeWorkbenchGrid(p: {
  state: IntakeState;
  target: IntakeAdoptTarget;
  onSelectDoc: (docId: string) => void;
  onSelectCand: (id: string) => void;
  onTargetChange: (t: IntakeAdoptTarget) => void;
  onAdopt: (candidateId: string, t: IntakeAdoptTarget) => void;
  onReject: (candidateId: string) => void;
}) {
  const { state } = p;
  const activeDoc =
    state.documents.find((d) => d.id === state.activeDocId) ?? state.documents[0] ?? null;
  const docCands = activeDoc ? state.candidates.filter((c) => c.documentId === activeDoc.id) : [];
  const selectedCand = docCands.find((c) => c.id === state.selectedCandId) ?? docCands[0] ?? null;

  return (
    <div className="grid grid-cols-1 divide-y divide-hairline @3xl:grid-cols-3 @3xl:divide-x @3xl:divide-y-0">
      <IntakeSourceColumn
        documents={state.documents}
        activeDoc={activeDoc}
        selectedCandidate={selectedCand}
        onSelectDoc={p.onSelectDoc}
      />
      <IntakeCandidatesColumn
        candidates={docCands}
        selectedId={selectedCand?.id ?? null}
        onSelect={p.onSelectCand}
      />
      <IntakeAdoptColumn
        candidate={selectedCand}
        target={p.target}
        busy={state.busy}
        onTargetChange={p.onTargetChange}
        onAdopt={p.onAdopt}
        onReject={p.onReject}
      />
    </div>
  );
}

export function DocumentIntakeSection({
  thesisId,
  onAdopted,
}: {
  thesisId: string;
  onAdopted?: (target: IntakeAdoptTarget) => void;
}) {
  const s = useDocumentIntake(thesisId, onAdopted);
  return (
    <Card className="overflow-hidden">
      <IntakeSectionHeader
        docCount={s.state.documents.length}
        candCount={s.state.candidates.length}
        uploadOpen={s.uploadOpen}
        onToggleUpload={() => s.setUploadOpen((v) => !v)}
      />
      {s.uploadOpen ? (
        <div id="kanon-intake-upload-bar">
          <IntakeUploadBar
            busy={s.state.busy}
            onExtract={s.onExtract}
            onCancel={() => s.setUploadOpen(false)}
          />
        </div>
      ) : null}
      {s.state.loading ? (
        <p className="px-6 py-6 text-xs text-ink-muted @md:px-7">加载文档核验工作台…</p>
      ) : s.state.loadError ? (
        <p className="px-6 py-6 text-xs text-status-warn @md:px-7">{s.state.loadError}</p>
      ) : s.state.documents.length === 0 ? (
        <p className="px-6 py-5 text-xs text-ink-muted">导入财报、纪要或研报，核验其中数字。</p>
      ) : (
        <IntakeWorkbenchGrid
          state={s.state}
          target={s.target}
          onSelectDoc={s.selectDocument}
          onSelectCand={(id) => s.setState((prev) => ({ ...prev, selectedCandId: id }))}
          onTargetChange={s.setTarget}
          onAdopt={(id, t) =>
            void s.runOp({ op: "adopt", candidateId: id, target: t }, "已采纳所选候选")
          }
          onReject={(id) => void s.runOp({ op: "reject", candidateId: id }, "已忽略该候选")}
        />
      )}
    </Card>
  );
}

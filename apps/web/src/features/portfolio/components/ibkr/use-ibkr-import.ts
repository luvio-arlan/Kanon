"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { numberFieldValue } from "@/shared/lib/input-values";
import {
  apiCommitIbkrImport,
  apiListPortfolioAccounts,
  apiPreviewIbkrImport,
  apiReverseIbkrBatch,
  type IbkrCommitData,
  type IbkrPreviewData,
  type IbkrReverseBatchData,
  type LedgerAccountSummary,
} from "../../lib/portfolio-w2-api";

function parseOptionalCash(raw: string): number | undefined {
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  const parsed = numberFieldValue(trimmed);
  return Number.isFinite(parsed) ? parsed : undefined;
}

export function useIbkrAccounts(open: boolean) {
  const [accounts, setAccounts] = useState<LedgerAccountSummary[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [accountId, setAccountId] = useState<string>("");
  const ctrlRef = useRef<AbortController | null>(null);
  const loadAccounts = useCallback(async () => {
    ctrlRef.current?.abort();
    const ctrl = new AbortController();
    ctrlRef.current = ctrl;
    setLoadError(false);
    const list = await apiListPortfolioAccounts(ctrl.signal);
    if (ctrl.signal.aborted) return;
    setLoaded(true);
    if (!list) {
      setLoadError(true);
      return;
    }
    setAccounts(list);
    setAccountId((prev) => (list.some((a) => a.id === prev) ? prev : (list[0]?.id ?? "")));
  }, []);

  useEffect(() => {
    if (!open) return;
    void loadAccounts();
    return () => ctrlRef.current?.abort();
  }, [open, loadAccounts]);

  const updateCash = (id: string, cashBalance: number) =>
    setAccounts((prev) => prev.map((a) => (a.id === id ? { ...a, cashBalance } : a)));

  return {
    accounts,
    loaded,
    loadError,
    accountId,
    setAccountId,
    updateCash,
    retry: () => void loadAccounts(),
  };
}

function useIbkrDraft() {
  const [payload, setPayload] = useState("");
  const [expectedCash, setExpectedCash] = useState("");
  const [noLeverage, setNoLeverage] = useState(false);
  const [requireReconciled, setRequireReconciled] = useState(false);
  const [batchId, setBatchId] = useState("");
  return {
    payload,
    setPayload,
    expectedCash,
    setExpectedCash,
    noLeverage,
    setNoLeverage,
    requireReconciled,
    setRequireReconciled,
    batchId,
    setBatchId,
  };
}

function useIbkrReverseAction(
  active: LedgerAccountSummary | null,
  batchId: string,
  updateCash: (id: string, cashBalance: number) => void,
) {
  const [reversing, setReversing] = useState(false);
  const [reversed, setReversed] = useState<IbkrReverseBatchData | null>(null);

  async function runReverse() {
    if (!active || !batchId.trim()) return;
    setReversing(true);
    const res = await apiReverseIbkrBatch({
      accountId: active.id,
      importBatchId: batchId.trim(),
    }).finally(() => setReversing(false));
    if (!res) return;
    setReversed(res);
    updateCash(active.id, res.cashBalance);
  }

  return { reversing, reversed, setReversed, runReverse };
}

function useIbkrImportActions(
  active: LedgerAccountSummary | null,
  draft: ReturnType<typeof useIbkrDraft>,
  onCommitted: (res: IbkrCommitData) => void,
) {
  const [busy, setBusy] = useState<"preview" | "commit" | null>(null);
  const [preview, setPreview] = useState<IbkrPreviewData | null>(null);
  const [commit, setCommit] = useState<IbkrCommitData | null>(null);

  async function runPreview() {
    if (!active || !draft.payload.trim()) return;
    if (draft.expectedCash.trim() && !Number.isFinite(numberFieldValue(draft.expectedCash)))
      return void toast.error("请核对期末现金金额");
    setBusy("preview");
    const res = await apiPreviewIbkrImport({
      accountId: active.id,
      format: "auto",
      payload: draft.payload,
      expectedEndingCash: parseOptionalCash(draft.expectedCash),
    }).finally(() => setBusy(null));
    if (res) setPreview(res);
  }

  async function runCommit() {
    if (!active || !draft.payload.trim()) return;
    if (draft.expectedCash.trim() && !Number.isFinite(numberFieldValue(draft.expectedCash)))
      return void toast.error("请核对期末现金金额");
    if (!draft.noLeverage) return void toast.error("请先勾选无融资杠杆确认");
    setBusy("commit");
    const res = await apiCommitIbkrImport({
      accountId: active.id,
      format: "auto",
      payload: draft.payload,
      expectedEndingCash: parseOptionalCash(draft.expectedCash),
      noLeverageConfirmed: draft.noLeverage,
      requireReconciled: draft.requireReconciled,
    }).finally(() => setBusy(null));
    if (!res) return;
    setCommit(res);
    setPreview({ reconciliation: res.reconciliation });
    onCommitted(res);
  }

  return { busy, preview, commit, runPreview, runCommit };
}

export function useIbkrWorkflow(
  active: LedgerAccountSummary | null,
  updateCash: (id: string, cashBalance: number) => void,
) {
  const draft = useIbkrDraft();
  const rev = useIbkrReverseAction(active, draft.batchId, updateCash);
  const imp = useIbkrImportActions(active, draft, (res) => {
    draft.setBatchId(res.importBatchId);
    rev.setReversed(null);
    if (active) updateCash(active.id, res.cashBalance);
  });
  return { ...draft, ...imp, ...rev };
}

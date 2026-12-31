"use client";

import type { MarketBootstrapResponse, ThesisDetail } from "@kanon/core";
import { useRef, useState } from "react";
import {
  apiBootstrapTicker,
  apiCreateThesis,
  isDraftSubmittable,
  type NewThesisDraft,
} from "./cockpit-api";

import { blankForm, editForm, selectCompany, withBootstrap } from "./new-thesis/draft";

function useTickerResolver() {
  const [bootstrapping, setBootstrapping] = useState(false);
  const [bootstrapNote, setBootstrapNote] = useState<string | null>(null);
  const resolvedTickerRef = useRef<string | null>(null);
  const requestSeqRef = useRef(0);
  const pending = useRef<AbortController | null>(null);

  async function resolveTicker(ticker: string, apply: (info: MarketBootstrapResponse) => void) {
    const clean = ticker.trim().toUpperCase();
    if (!clean) return;
    pending.current?.abort();
    const ctrl = new AbortController();
    pending.current = ctrl;
    const seq = ++requestSeqRef.current;
    setBootstrapping(true);
    const info = await apiBootstrapTicker(clean, { quiet: true, signal: ctrl.signal }).finally(
      () => {
        if (seq === requestSeqRef.current) setBootstrapping(false);
      },
    );
    if (seq !== requestSeqRef.current) return;
    resolvedTickerRef.current = clean;
    setBootstrapNote(info ? info.notice : "未能自动识别，可继续手动填写公司信息与参考价");
    if (info) apply(info);
  }

  function invalidate(nextTicker?: string) {
    if (nextTicker !== undefined && nextTicker.trim().toUpperCase() === resolvedTickerRef.current) {
      return;
    }
    pending.current?.abort();
    requestSeqRef.current += 1;
    resolvedTickerRef.current = null;
    setBootstrapping(false);
    setBootstrapNote(null);
  }

  const isResolved = (ticker: string) => ticker.trim().toUpperCase() === resolvedTickerRef.current;

  return { bootstrapping, bootstrapNote, resolveTicker, invalidate, isResolved };
}

function useEntry(requested?: NewThesisDraft | null) {
  const [form, setForm] = useState(blankForm);
  const [handled, setHandled] = useState<NewThesisDraft | null>(null);
  const resolver = useTickerResolver();
  const select = (preset: NewThesisDraft) =>
    setForm((prev) => selectCompany(prev, preset.ticker, preset));
  if (requested && requested !== handled) {
    setHandled(requested);
    select(requested);
  }
  const patch = (p: Partial<NewThesisDraft>) => {
    if (p.ticker !== undefined) resolver.invalidate(p.ticker);
    setForm((prev) => editForm(prev, p));
  };
  const bootstrap = (ticker: string, preset = false) =>
    resolver.resolveTicker(ticker, (info) => setForm((prev) => withBootstrap(prev, info, preset)));
  const pickPreset = (preset: NewThesisDraft) => {
    resolver.invalidate();
    select(preset);
    void bootstrap(preset.ticker, true);
  };
  function reset() {
    setForm(blankForm());
    resolver.invalidate();
  }
  return { draft: form.draft, patch, pickPreset, reset, resolver, bootstrap };
}

function identifyNote(
  draft: ReturnType<typeof blankForm>["draft"],
  resolver: ReturnType<typeof useTickerResolver>,
  requested?: NewThesisDraft | null,
) {
  const { bootstrapNote } = resolver;
  if (draft.editedPrice && draft.currentPrice)
    return ["使用手填参考价", bootstrapNote].filter(Boolean).join(" · ");
  if (!resolver.bootstrapping && !bootstrapNote && draft.ticker === requested?.ticker)
    return "暂无可用报价，请填写参考价后再创建。";
  return bootstrapNote;
}

export function useNewThesisDraft(
  onOpenChange: (open: boolean) => void,
  onCreated: (thesis: ThesisDetail) => void,
  requested?: NewThesisDraft | null,
) {
  const { draft, patch, pickPreset, reset, resolver, bootstrap } = useEntry(requested);
  const [submitting, setSubmitting] = useState(false);
  const handleBootstrap = () => bootstrap(draft.ticker);
  const handleTickerBlur = () => {
    if (!draft.ticker.trim() || resolver.isResolved(draft.ticker) || resolver.bootstrapping) return;
    void handleBootstrap();
  };
  const canSubmit = isDraftSubmittable(draft) && !submitting && !resolver.bootstrapping;
  async function handleCreate() {
    if (!canSubmit) return;
    setSubmitting(true);
    const created = await apiCreateThesis(draft).finally(() => setSubmitting(false));
    if (!created) return;
    reset();
    onOpenChange(false);
    onCreated(created);
  }
  return {
    draft,
    submitting,
    bootstrapping: resolver.bootstrapping,
    bootstrapNote: identifyNote(draft, resolver, requested),
    canSubmit,
    patch,
    pickPreset,
    handleBootstrap,
    handleTickerBlur,
    handleCreate,
  };
}

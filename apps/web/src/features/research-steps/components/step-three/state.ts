"use client";

import type {
  CrossCheck,
  EarningsDigest,
  GlossaryTerm,
  InboundCrossCheck,
  ResearchNote,
  SecSnapshot,
  ThesisDetail,
  ThesisSummary,
} from "@kanon/core";
import { CrossCheckSchema } from "@kanon/core";
import { useContext, useEffect, useState } from "react";
import { toast } from "sonner";
import {
  type AutoSaveStatus,
  DraftOwner,
  useThesisStepDraft,
} from "@/shared/hooks/use-thesis-step-draft";
import {
  clearStoredDraft,
  draftStorageKey,
  readStoredDraft,
  writeStoredDraft,
} from "@/shared/lib/draft-storage";
import type { SaveOutcome } from "@/shared/lib/network/save-failure";
import { buildClippedCrossCheck } from "../../lib/cross-check-helpers";
import { refreshStepThreeAfterIntakeAdopt } from "../../lib/intake-api";
import { nextAlignment } from "../cross-check-editor";

export interface StepFirstPrinciplesProps {
  thesis: ThesisDetail;
  allTheses?: readonly ThesisSummary[];
  inboundCrossChecks?: readonly InboundCrossCheck[];
  glossary: readonly GlossaryTerm[];
  secSnapshot: SecSnapshot | null;
  restatements?: ReadonlyArray<{
    concept: string;
    periodEnd: string;
    originalValue: number;
    restatedValue: number;
    restatedAccession: string;
  }>;
  secSyncing: boolean;
  researchNotes?: readonly ResearchNote[];
  digestLoading: boolean;
  digest: EarningsDigest | null;
  onSyncChange?: (status: AutoSaveStatus, flush: (() => Promise<void>) | null) => void;
  onAsk?: (question: string) => void;
  onSyncSec: () => Promise<void>;
  onSecSnapshotSaved?: (next: SecSnapshot) => void;
  onResearchNotesChange?: (next: ResearchNote[]) => void;
  onRunDigest: (sourceText?: string) => Promise<void>;
  onSaveCrossChecks: (items: CrossCheck[]) => Promise<SaveOutcome>;
  onPromoteExitRule?: (rule: string) => void;
}

function useTranscriptDraft(thesisId: string, fallbackNote: string) {
  const owner = useContext(DraftOwner);
  const key = owner ? `kanon-transcript:${thesisId}:${owner}` : null;
  const [transcript, setTranscript] = useState(fallbackNote);
  useEffect(() => {
    if (!key) return;
    const saved = readStoredDraft(key, (v): v is string => typeof v === "string");
    if (saved?.baseVersion === "v1") setTranscript(saved.value);
  }, [key]);
  const change = (value: string) => {
    setTranscript(value);
    if (!key) return;
    if (value.trim()) writeStoredDraft(key, "v1", value);
    else clearStoredDraft(key);
  };
  return [transcript, change] as const;
}

export function useStepThreeState(props: StepFirstPrinciplesProps) {
  const notes = props.researchNotes ?? [];
  const d = useThesisStepDraft({
    storageKey: draftStorageKey(props.thesis.id, "step3"),
    serverValue: props.thesis.crossChecks,
    serverVersion: props.thesis.updatedAt,
    onSyncChange: props.onSyncChange,
    validateStored: (v): v is CrossCheck[] => CrossCheckSchema.array().safeParse(v).success,
    onSave: props.onSaveCrossChecks,
  });
  const [transcript, setTranscript] = useTranscriptDraft(props.thesis.id, notes[0]?.content ?? "");
  const [clipperOpen, setClipperOpen] = useState(false);
  const [manualOpen, setManualOpen] = useState(false);
  const cycle = (id: string) =>
    d.setDraft((p) =>
      p.map((i) => (i.id === id ? { ...i, alignment: nextAlignment(i.alignment) } : i)),
    );
  const linkHyp = (id: string, hypothesisId: string | null) =>
    d.setDraft((p) => p.map((i) => (i.id === id ? { ...i, hypothesisId } : i)));
  const clip = (excerpt: string, anchor: string) => {
    d.setDraft((p) => [...p, buildClippedCrossCheck(props.thesis.companyName, excerpt, anchor)]);
    toast.success("已摘录至交叉验证");
  };
  const onIntakeAdopted = (
    target: Parameters<typeof refreshStepThreeAfterIntakeAdopt>[0]["target"],
  ) => {
    void refreshStepThreeAfterIntakeAdopt({
      target,
      thesisId: props.thesis.id,
      ticker: props.thesis.ticker,
      onResearchNotesChange: props.onResearchNotesChange,
      onSecSnapshotSaved: props.onSecSnapshotSaved,
    });
  };
  return {
    notes,
    d,
    transcript,
    setTranscript,
    clipperOpen,
    setClipperOpen,
    manualOpen,
    setManualOpen,
    cycle,
    linkHyp,
    clip,
    onIntakeAdopted,
  };
}

export type StepThreeState = ReturnType<typeof useStepThreeState>;

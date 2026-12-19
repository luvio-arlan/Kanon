"use client";

import type {
  GlossaryTerm,
  Hypothesis,
  RedTeamReport,
  SecAnnualFinancial,
  SecQuarterlyFinancial,
  ThesisCatalyst,
  ThesisDetail,
} from "@kanon/core";
import {
  AgentThinking,
  Button,
  ComposerLoader,
  KANON_LENS_VARIANTS,
  SegmentedTabs,
  segmentedPanelProps,
  useFirstPaintInitial,
} from "@kanon/ui";
import { IconPlus, IconScale } from "@tabler/icons-react";
import { motion } from "framer-motion";
import { useCallback, useRef, useState } from "react";
import { type AutoSaveStatus, useThesisStepDraft } from "@/shared/hooks/use-thesis-step-draft";
import { draftStorageKey } from "@/shared/lib/draft-storage";
import type { SaveOutcome } from "@/shared/lib/network/save-failure";
import { buildExtraHypothesis, isHypothesisArray, swapHypotheses } from "../lib/hypothesis-helpers";
import { CatalystLedgerSection } from "./catalysts/catalyst-ledger-section";
import { HypothesisEditorCard } from "./hypothesis-editor-card";
import { RedTeamResultCard } from "./red-team-result-card";

type StepTwoLens = "hypotheses" | "catalysts";

export interface StepHypothesesProps {
  thesis: ThesisDetail;
  glossary: readonly GlossaryTerm[];
  annuals?: readonly SecAnnualFinancial[];
  quarterlies?: readonly SecQuarterlyFinancial[];
  redTeamLoading: boolean;
  redTeam: RedTeamReport | null;
  redTeamAt?: string | null;
  onSyncChange?: (status: AutoSaveStatus, flush: (() => Promise<void>) | null) => void;
  onSave: (hypotheses: Hypothesis[]) => Promise<SaveOutcome>;
  onSaveCatalysts: (catalysts: ThesisCatalyst[]) => Promise<SaveOutcome>;
  onRunRedTeam: () => Promise<void>;
  onPromoteRedTeamRule?: (rule: string) => void;
}

function isValidHypotheses(items: readonly Hypothesis[]): boolean {
  return (
    items.length >= 3 &&
    items.length <= 5 &&
    items.every((h) => Boolean(h.title.trim() && h.metricLabel.trim() && h.threshold.trim()))
  );
}

function StepTwoHeader({ loading, onRun }: { loading: boolean; onRun: () => Promise<void> }) {
  return (
    <header className="flex flex-wrap items-center justify-between gap-4 border-b border-hairline pb-4">
      <h1 className="text-step-title font-semibold leading-tight tracking-[-0.025em] text-ink-primary">
        核心假设与催化剂
      </h1>
      <Button variant="coral" size="sm" loading={loading} onClick={onRun}>
        {!loading ? <IconScale size={15} stroke={1.5} /> : null}
        <span>{loading ? "推演中" : "反向质询"}</span>
      </Button>
    </header>
  );
}

function HypothesesRedTeamSlot({
  loading,
  report,
  generatedAt,
  onPromote,
}: {
  loading: boolean;
  report: RedTeamReport | null;
  generatedAt?: string | null;
  onPromote?: (rule: string) => void;
}) {
  return (
    <>
      {loading ? (
        <ComposerLoader active radius={14}>
          <div className="kanon-surface-specular rounded-panel border border-hairline bg-surface px-5 py-4">
            <AgentThinking variant="stars" label="正在从空头视角审视核心假设盲区" />
          </div>
        </ComposerLoader>
      ) : null}
      {report ? (
        <RedTeamResultCard report={report} generatedAt={generatedAt} onPromoteRule={onPromote} />
      ) : null}
    </>
  );
}

function AddHypothesisButton({ visible, onAdd }: { visible: boolean; onAdd: () => void }) {
  if (!visible) return null;
  return (
    <button
      type="button"
      onClick={onAdd}
      className="flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-panel border border-hairline bg-surface/60 py-3 text-xs font-medium text-ink-secondary transition-colors duration-150 ease-[var(--ease-kanon)] hover:border-strong hover:bg-surface hover:text-ink-primary"
    >
      <IconPlus size={14} stroke={1.5} />
      <span>增补核心假设</span>
    </button>
  );
}

function IncompleteHypothesesNotice({ visible }: { visible: boolean }) {
  if (!visible) return null;
  return (
    <div
      role="status"
      className="rounded-control border border-status-warn/30 bg-status-warn-soft/50 px-3.5 py-2 text-xs text-status-warn"
    >
      有未补全的假设条目（需填写标题、跟踪指标与证伪阈值），补全后自动同步，当前仅暂存本地草稿。
    </div>
  );
}

function HypothesesLensBody(p: {
  props: StepHypothesesProps;
  onSyncChange?: (status: AutoSaveStatus, flush: (() => Promise<void>) | null) => void;
}) {
  const { props, onSyncChange } = p;
  const d = useThesisStepDraft({
    storageKey: draftStorageKey(props.thesis.id, "step2"),
    serverValue: props.thesis.hypotheses,
    serverVersion: props.thesis.updatedAt,
    canSaveDraft: isValidHypotheses,
    onSyncChange,
    validateStored: isHypothesisArray,
    onSave: props.onSave,
  });
  const addExtra = () =>
    d.setDraft((prev) => [...prev, buildExtraHypothesis(props.thesis.id, prev.length + 1)]);
  return (
    <>
      <IncompleteHypothesesNotice visible={d.isDirty && !isValidHypotheses(d.draft)} />
      <div className="space-y-4">
        {d.draft.map((item, idx) => (
          <HypothesisEditorCard
            key={item.id}
            index={idx}
            total={d.draft.length}
            item={item}
            glossary={props.glossary}
            annuals={props.annuals}
            quarterlies={props.quarterlies}
            linkedChecks={props.thesis.crossChecks.filter((cc) => cc.hypothesisId === item.id)}
            onChange={(n) => d.setDraft((prev) => prev.map((it, i) => (i === idx ? n : it)))}
            onMove={(delta) => d.setDraft((prev) => swapHypotheses(prev, idx, delta))}
            onRemove={
              d.draft.length > 3
                ? () => d.setDraft((p) => p.filter((_, i) => i !== idx))
                : undefined
            }
          />
        ))}
      </div>
      <AddHypothesisButton visible={d.draft.length < 5} onAdd={addExtra} />
      <HypothesesRedTeamSlot
        loading={props.redTeamLoading}
        report={props.redTeam}
        generatedAt={props.redTeamAt}
        onPromote={props.onPromoteRedTeamRule}
      />
    </>
  );
}

function useStepTwoLens(onSyncChange?: StepHypothesesProps["onSyncChange"]) {
  const [lens, setLens] = useState<StepTwoLens>("hypotheses");
  const lensFlushRef = useRef<(() => Promise<void>) | null>(null);
  const handleSyncChange = useCallback(
    (status: AutoSaveStatus, flush: (() => Promise<void>) | null) => {
      lensFlushRef.current = flush;
      onSyncChange?.(status, flush);
    },
    [onSyncChange],
  );
  const switchLens = (next: StepTwoLens) => {
    if (next === lens) return;
    if (lensFlushRef.current) void lensFlushRef.current();
    setLens(next);
  };
  return { lens, handleSyncChange, switchLens };
}

export function StepHypotheses(props: StepHypothesesProps) {
  const { lens, handleSyncChange, switchLens } = useStepTwoLens(props.onSyncChange);
  const lensInitial = useFirstPaintInitial(lens);
  const [catalystCount, setCatalystCount] = useState(props.thesis.catalysts.length);
  return (
    <div className="space-y-6">
      <StepTwoHeader loading={props.redTeamLoading} onRun={props.onRunRedTeam} />
      <SegmentedTabs
        ariaLabel="研究假设"
        layoutId="step2-lens-tabs"
        value={lens}
        onChange={switchLens}
        items={[
          { id: "hypotheses", label: "核心假设", count: props.thesis.hypotheses.length },
          { id: "catalysts", label: "催化剂日程", count: catalystCount },
        ]}
      />
      <motion.div
        {...segmentedPanelProps("step2-lens-tabs", lens)}
        key={lens}
        variants={KANON_LENS_VARIANTS}
        initial={lensInitial}
        animate="center"
        className="min-h-[360px] space-y-5"
      >
        {lens === "catalysts" ? (
          <CatalystLedgerSection
            thesisId={props.thesis.id}
            serverCatalysts={props.thesis.catalysts}
            serverVersion={props.thesis.updatedAt}
            onSyncChange={handleSyncChange}
            onSave={props.onSaveCatalysts}
            onCountChange={setCatalystCount}
          />
        ) : (
          <HypothesesLensBody props={props} onSyncChange={handleSyncChange} />
        )}
      </motion.div>
    </div>
  );
}

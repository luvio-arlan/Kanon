"use client";
import type {
  CreateDisciplineEntryInput,
  CreateQuarterlyReviewInput,
  InvestmentMemo,
  QuarterlyReview,
  ThesisDetail,
  ThesisRevision,
} from "@kanon/core";
import {
  Button,
  KANON_LENS_VARIANTS,
  KANON_TRANSITION_FAST,
  SegmentedTabs,
  segmentedPanelProps,
  useFirstPaintInitial,
} from "@kanon/ui";
import { IconChevronUp, IconFileDiff, IconPlus } from "@tabler/icons-react";
import { AnimatePresence, motion } from "framer-motion";
import { useState } from "react";
import { PositionEditorPanel } from "@/features/portfolio";
import { CognitiveCalibrationPanel } from "./cognitive-calibration-panel";
import { DecisionComposerCard } from "./discipline-composer";
import { DisciplineTimeline } from "./discipline-timeline";
import { EarningsDeltaPanel } from "./earnings-delta";
import { ForecastAndIcPanel } from "./forecast-and-ic-panel";
import { InvestmentMemoCard } from "./investment-memo-card";
import { QuarterlyReviewPanel } from "./quarterly-review-panel";
import { RevisionTimeline } from "./revision-timeline";

export interface DisciplineJournalProps {
  thesis: ThesisDetail;
  livePrice?: number | null;
  revisions: readonly ThesisRevision[];
  reviews: readonly QuarterlyReview[];
  submitting: boolean;
  memoLoading: boolean;
  investmentMemo: InvestmentMemo | null;
  redTeamExitSuggestion?: string;
  promotedExitRule?: string | null;
  onClearPromotedRule?: () => void;
  onSubmitDiscipline: (entry: CreateDisciplineEntryInput) => Promise<boolean>;
  onSubmitReview: (input: CreateQuarterlyReviewInput) => Promise<boolean>;
  onPositionUpdated?: (updated: ThesisDetail) => void;
  onGenerateMemo: () => Promise<void>;
}

type Step5Tab = "ledger" | "reviews" | "calibration" | "memo" | "revisions";
type Step5ContentProps = DisciplineJournalProps & {
  tab: Step5Tab;
  composerOpen: boolean;
  onCloseComposer: () => void;
};

function buildStep5TabItems(props: DisciplineJournalProps) {
  return [
    { id: "ledger" as const, label: "交易纪律台账", count: props.thesis.disciplineEntries.length },
    { id: "reviews" as const, label: "季度复盘", count: props.reviews.length },
    { id: "calibration" as const, label: "认知校准" },
    { id: "memo" as const, label: "投研备忘录" },
    { id: "revisions" as const, label: "演进日志", count: props.revisions.length },
  ];
}

function LedgerPanel(props: Omit<Step5ContentProps, "tab">) {
  const motionKey = props.promotedExitRule || "composer";
  return (
    <div className="space-y-5">
      {props.onPositionUpdated ? (
        <PositionEditorPanel thesis={props.thesis} onUpdated={props.onPositionUpdated} />
      ) : null}
      <AnimatePresence initial={false}>
        {props.composerOpen ? (
          <motion.div key={motionKey} {...STEP5_DRAWER_ANIM}>
            <DecisionComposerCard
              defaultPrice={props.livePrice ?? props.thesis.currentPrice}
              initialExitRule={props.promotedExitRule}
              submitting={props.submitting}
              redTeamExitSuggestion={props.redTeamExitSuggestion}
              canCollapse={props.thesis.disciplineEntries.length > 0}
              onClose={props.onCloseComposer}
              onSubmit={props.onSubmitDiscipline}
            />
          </motion.div>
        ) : null}
      </AnimatePresence>
      <DisciplineTimeline
        entries={props.thesis.disciplineEntries}
        currentPrice={props.livePrice ?? props.thesis.currentPrice}
      />
    </div>
  );
}

function Step5TabContent(props: Step5ContentProps) {
  const tabInitial = useFirstPaintInitial(props.tab);
  return (
    <motion.div
      {...segmentedPanelProps("step5-mode-tabs", props.tab)}
      key={props.tab}
      variants={KANON_LENS_VARIANTS}
      initial={tabInitial}
      animate="center"
      className="min-h-[360px]"
    >
      {props.tab === "reviews" ? (
        <QuarterlyReviewPanel
          thesis={props.thesis}
          reviews={props.reviews}
          submitting={props.submitting}
          onSubmitReview={props.onSubmitReview}
        />
      ) : props.tab === "calibration" ? (
        <div className="space-y-6">
          <CognitiveCalibrationPanel
            thesis={props.thesis}
            reviews={props.reviews}
            livePrice={props.livePrice}
          />
          <ForecastAndIcPanel thesisId={props.thesis.id} ticker={props.thesis.ticker} />
        </div>
      ) : props.tab === "memo" ? (
        <InvestmentMemoCard
          thesisId={props.thesis.id}
          memo={props.investmentMemo}
          loading={props.memoLoading}
          onGenerate={props.onGenerateMemo}
        />
      ) : props.tab === "revisions" ? (
        <RevisionTimeline revisions={props.revisions} />
      ) : (
        <LedgerPanel {...props} />
      )}
    </motion.div>
  );
}

function Step5Toolbar(p: {
  props: DisciplineJournalProps;
  tab: Step5Tab;
  deltaOpen: boolean;
  composerOpen: boolean;
  onTabChange: (t: Step5Tab) => void;
  onToggleDelta: () => void;
  onToggleComposer: () => void;
}) {
  const ComposerIcon = p.composerOpen ? IconChevronUp : IconPlus;
  return (
    <>
      <header className="border-b border-hairline pb-4">
        <h1 className="text-step-title font-semibold leading-tight tracking-[-0.025em] text-ink-primary">
          纪律与备忘录
        </h1>
      </header>
      <div className="no-print flex flex-wrap items-center justify-between gap-3">
        <SegmentedTabs
          ariaLabel="研究记录"
          layoutId="step5-mode-tabs"
          value={p.tab}
          onChange={p.onTabChange}
          items={buildStep5TabItems(p.props)}
        />
        <div className="flex items-center gap-2">
          <Button
            variant={p.deltaOpen ? "titanium" : "outline"}
            size="sm"
            onClick={p.onToggleDelta}
          >
            <IconFileDiff size={15} stroke={1.5} />
            <span>更新本季</span>
          </Button>
          {p.tab === "ledger" ? (
            <Button variant="primary" size="sm" onClick={p.onToggleComposer}>
              <ComposerIcon size={15} stroke={1.5} />
              <span>{p.composerOpen ? "收起记录单" : "记录新决策"}</span>
            </Button>
          ) : null}
        </div>
      </div>
    </>
  );
}

const STEP5_DRAWER_ANIM = {
  initial: { opacity: 0, y: -6 },
  animate: { opacity: 1, y: 0 },
  exit: { opacity: 0, y: -6 },
  transition: KANON_TRANSITION_FAST,
};

function Step5DeltaDrawer(p: {
  open: boolean;
  thesis: ThesisDetail;
  livePrice?: number | null;
  onClose: () => void;
}) {
  return (
    <AnimatePresence initial={false}>
      {p.open ? (
        <motion.div key={p.thesis.id} {...STEP5_DRAWER_ANIM}>
          <EarningsDeltaPanel thesis={p.thesis} livePrice={p.livePrice} onClose={p.onClose} />
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}

export function DisciplineJournal(props: DisciplineJournalProps) {
  const [tab, setTab] = useState<Step5Tab>("ledger");
  const [seenPromo, setSeenPromo] = useState<string | null>(props.promotedExitRule ?? null);
  const [deltaOpen, setDeltaOpen] = useState(false);
  const [composerOpen, setComposerOpen] = useState(
    props.thesis.disciplineEntries.length === 0 || Boolean(props.promotedExitRule),
  );
  if (props.promotedExitRule && props.promotedExitRule !== seenPromo) {
    setSeenPromo(props.promotedExitRule);
    setTab("ledger");
    setComposerOpen(true);
  }
  const closeComposer = () => {
    setComposerOpen(false);
    props.onClearPromotedRule?.();
  };
  return (
    <div className="space-y-6">
      <Step5Toolbar
        props={props}
        tab={tab}
        deltaOpen={deltaOpen}
        composerOpen={composerOpen}
        onTabChange={setTab}
        onToggleDelta={() => setDeltaOpen((v) => !v)}
        onToggleComposer={() => setComposerOpen((v) => !v)}
      />
      <Step5DeltaDrawer
        open={deltaOpen}
        thesis={props.thesis}
        livePrice={props.livePrice}
        onClose={() => setDeltaOpen(false)}
      />
      <Step5TabContent
        {...props}
        tab={tab}
        composerOpen={composerOpen}
        onCloseComposer={closeComposer}
      />
    </div>
  );
}

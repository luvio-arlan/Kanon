"use client";

import {
  type CreateDisciplineEntryInput,
  resolveThesisCurrency,
  type ThesisDetail,
} from "@kanon/core";
import { KANON_TRANSITION_FAST } from "@kanon/ui";
import { AnimatePresence, motion } from "framer-motion";
import { PositionEditorPanel } from "@/features/portfolio";
import { DecisionComposerCard } from "./discipline-composer";
import { DisciplineTimeline } from "./discipline-timeline";

export const STEP5_DRAWER_ANIM = {
  initial: { opacity: 0, y: -6 },
  animate: { opacity: 1, y: 0 },
  exit: { opacity: 0, y: -6 },
  transition: KANON_TRANSITION_FAST,
};

interface LedgerPanelProps {
  thesis: ThesisDetail;
  livePrice?: number | null;
  submitting: boolean;
  composerOpen: boolean;
  redTeamExitSuggestion?: string;
  promotedExitRule?: string | null;
  onCloseComposer: () => void;
  onSubmitDiscipline: (entry: CreateDisciplineEntryInput) => Promise<boolean>;
  onPositionUpdated?: (updated: ThesisDetail) => void;
}

export function LedgerPanel(props: LedgerPanelProps) {
  const currency = resolveThesisCurrency({ ticker: props.thesis.ticker });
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
              currency={currency}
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
        currency={currency}
      />
    </div>
  );
}

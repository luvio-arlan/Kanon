"use client";

import type {
  BusinessFilter,
  GlossaryTerm,
  SecAnnualFinancial,
  ThesisDetail,
  ThesisStatus,
} from "@kanon/core";
import { isStarterConviction } from "@kanon/core";
import { Badge, Button } from "@kanon/ui";
import { IconArrowRight } from "@tabler/icons-react";
import { useMemo } from "react";
import { StepHeader } from "@/shared/components/step-header";
import { type AutoSaveStatus, useThesisStepDraft } from "@/shared/hooks/use-thesis-step-draft";
import { draftStorageKey } from "@/shared/lib/draft-storage";
import type { SaveOutcome } from "@/shared/lib/network/save-failure";
import { describeFilterStatus } from "../lib/filter-status";
import { BusinessFilterNotesCard, ThesisStatement } from "./business-filter-notes";
import { DimensionsCard } from "./step-one/dimensions-card";
import { VariantPerceptionCard } from "./variant-perception-card";

export interface StepBusinessFilterProps {
  thesis: ThesisDetail;
  glossary: readonly GlossaryTerm[];
  annuals?: readonly SecAnnualFinancial[];
  saving: boolean;
  onJumpToStep?: (step: 1 | 2 | 3 | 4 | 5) => void;
  onSyncChange?: (status: AutoSaveStatus, flush: (() => Promise<void>) | null) => void;
  onSave: (
    payload: {
      status: ThesisStatus;
      convictionSummary: string;
      businessFilter: BusinessFilter;
    },
    options?: { silent?: boolean },
  ) => Promise<SaveOutcome>;
}

function StepOneMasthead({
  status,
  filter,
  onJumpToStep,
}: {
  status: ThesisStatus;
  filter: BusinessFilter;
  onJumpToStep?: (step: 1 | 2 | 3 | 4 | 5) => void;
}) {
  const { statusText, statusTone } = describeFilterStatus(status, filter);

  return (
    <StepHeader
      step={1}
      status={
        <Badge variant={statusTone} className="px-2.5 py-1 text-xs">
          {statusText}
        </Badge>
      }
    >
      {onJumpToStep
        ? (
            [
              [3, "先看财务事实"],
              [4, "先看隐含预期"],
            ] as const
          ).map(([step, label]) => (
            <Button
              key={step}
              variant="ghost"
              size="sm"
              onClick={() => onJumpToStep(step)}
              className="-ml-4 mr-4 @3xl:-mr-4 @3xl:ml-4"
            >
              {label}
              <IconArrowRight size={14} stroke={1.5} />
            </Button>
          ))
        : null}
    </StepHeader>
  );
}

interface Step1Draft {
  status?: ThesisStatus;
  filter: BusinessFilter;
  summary: string;
}

function isStep1Draft(val: unknown): val is Step1Draft {
  if (!val || typeof val !== "object") return false;
  const rec = val as { filter?: unknown; summary?: unknown };
  return typeof rec.summary === "string" && Boolean(rec.filter && typeof rec.filter === "object");
}

function useStep1Draft(props: StepBusinessFilterProps) {
  const serverValue = useMemo<Step1Draft>(
    () => ({
      status: props.thesis.status,
      filter: props.thesis.businessFilter,
      summary: isStarterConviction(props.thesis.convictionSummary)
        ? ""
        : props.thesis.convictionSummary,
    }),
    [props.thesis.status, props.thesis.businessFilter, props.thesis.convictionSummary],
  );
  return useThesisStepDraft({
    storageKey: draftStorageKey(props.thesis.id, "step1"),
    serverValue,
    serverVersion: props.thesis.updatedAt,
    onSyncChange: props.onSyncChange,
    validateStored: isStep1Draft,
    onSave: (val) =>
      props.onSave(
        {
          status: val.status ?? props.thesis.status,
          convictionSummary: val.summary.trim() || props.thesis.convictionSummary,
          businessFilter: val.filter,
        },
        { silent: true },
      ),
  });
}

export function StepBusinessFilter(props: StepBusinessFilterProps) {
  const { thesis, glossary, annuals = [], saving, onSave } = props;
  const d = useStep1Draft(props);
  const nextStatus: ThesisStatus = thesis.status === "archived_veto" ? "active" : "archived_veto";
  const patchFilter = (patch: Partial<BusinessFilter>) =>
    d.setDraft((prev) => ({ ...prev, filter: { ...prev.filter, ...patch } }));
  const toggleArchive = () => {
    const nextSummary = d.draft.summary.trim() || thesis.convictionSummary;
    const nextFilter: BusinessFilter = {
      ...d.draft.filter,
      vetoReason:
        nextStatus === "archived_veto" ? d.draft.filter.notes || "暂未通过商业质量初筛" : "",
    };
    d.cancel();
    void onSave({
      status: nextStatus,
      convictionSummary: nextSummary,
      businessFilter: nextFilter,
    });
  };
  return (
    <div className="space-y-6">
      <StepOneMasthead
        status={thesis.status}
        filter={d.draft.filter}
        onJumpToStep={props.onJumpToStep}
      />
      <ThesisStatement
        value={d.draft.summary}
        onChange={(summary) => d.setDraft((prev) => ({ ...prev, summary }))}
      />
      <DimensionsCard
        filter={d.draft.filter}
        annuals={annuals}
        glossary={glossary}
        onSelect={(k, v) => patchFilter({ [k]: v })}
      />
      <VariantPerceptionCard filter={d.draft.filter} onPatch={patchFilter} />
      <BusinessFilterNotesCard
        status={thesis.status}
        notes={d.draft.filter.notes}
        saving={saving}
        onNotes={(notes) => patchFilter({ notes })}
        onToggleArchive={toggleArchive}
      />
    </div>
  );
}

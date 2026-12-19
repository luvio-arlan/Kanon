"use client";

import type {
  BusinessFilter,
  GlossaryTerm,
  SecAnnualFinancial,
  SecQuarterlyFinancial,
  ThesisDetail,
  ThesisStatus,
} from "@kanon/core";
import { isStarterConviction } from "@kanon/core";
import { Badge } from "@kanon/ui";
import { useMemo } from "react";
import { type AutoSaveStatus, useThesisStepDraft } from "@/shared/hooks/use-thesis-step-draft";
import { draftStorageKey } from "@/shared/lib/draft-storage";
import type { SaveOutcome } from "@/shared/lib/network/save-failure";
import { describeFilterStatus } from "../lib/filter-status";
import { BusinessFilterNotesCard } from "./business-filter-notes";
import { SecAnnualsTable } from "./sec-annuals-table";
import { DimensionsCard } from "./step-one/dimensions-card";
import { VariantPerceptionCard } from "./variant-perception-card";

export interface StepBusinessFilterProps {
  thesis: ThesisDetail;
  glossary: readonly GlossaryTerm[];
  annuals?: readonly SecAnnualFinancial[];
  quarterlies?: readonly SecQuarterlyFinancial[];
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
    <header className="flex flex-wrap items-center justify-between gap-4 border-b border-hairline pb-4">
      <div className="flex items-center gap-3">
        <h1 className="text-step-title font-semibold leading-tight tracking-[-0.025em] text-ink-primary">
          商业质量评估
        </h1>
        <Badge variant={statusTone} className="px-2.5 py-1 text-xs">
          {statusText}
        </Badge>
      </div>
      {onJumpToStep ? (
        <div className="flex items-center gap-1.5 text-xs">
          {(
            [
              [3, "先看财务事实 →"],
              [4, "先看隐含预期 →"],
            ] as const
          ).map(([step, label]) => (
            <button
              key={step}
              type="button"
              onClick={() => onJumpToStep(step)}
              className="cursor-pointer rounded-pill border border-hairline bg-surface px-3 py-1 text-ink-secondary shadow-button transition-[border-color,color,background-color,box-shadow] duration-150 ease-[var(--ease-kanon)] hover:border-strong hover:text-ink-primary active:bg-muted/70"
            >
              {label}
            </button>
          ))}
        </div>
      ) : null}
    </header>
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
  const { thesis, glossary, annuals = [], quarterlies = [], saving, onSave } = props;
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
      <DimensionsCard
        filter={d.draft.filter}
        annuals={annuals}
        glossary={glossary}
        onSelect={(k, v) => patchFilter({ [k]: v })}
      />
      <VariantPerceptionCard filter={d.draft.filter} onPatch={patchFilter} />
      {annuals.length > 0 ? (
        <SecAnnualsTable annuals={annuals} quarterlies={quarterlies} title="历史财务佐证" />
      ) : null}
      <BusinessFilterNotesCard
        status={thesis.status}
        summary={d.draft.summary}
        notes={d.draft.filter.notes}
        saving={saving}
        onSummary={(summary) => d.setDraft((prev) => ({ ...prev, summary }))}
        onNotes={(notes) => patchFilter({ notes })}
        onToggleArchive={toggleArchive}
      />
    </div>
  );
}

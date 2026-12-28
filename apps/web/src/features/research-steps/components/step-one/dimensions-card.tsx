"use client";

import {
  type BusinessFilter,
  detectBusinessFilterConflicts,
  type EvidenceCheckedKey,
  type FilterVerdict,
  type GlossaryTerm,
  type SecAnnualFinancial,
} from "@kanon/core";
import { ButtonGroup, ButtonGroupItem, Card } from "@kanon/ui";
import { IconAlertTriangle } from "@tabler/icons-react";
import { useMemo } from "react";
import { GlossaryText } from "@/features/glossary";
import {
  BUSINESS_FILTER_DIMENSIONS as DIMENSIONS,
  type FilterKey,
  BUSINESS_FILTER_VERDICTS as VERDICTS,
} from "../../lib/business-filter-config";

function EvidenceConflictNote({ message }: { message: string }) {
  return (
    <p
      role="note"
      className="mt-2 flex items-start gap-1.5 text-xs leading-relaxed text-status-warn"
    >
      <IconAlertTriangle size={13} stroke={1.5} className="mt-0.5 shrink-0" aria-hidden="true" />
      <span>与财报事实存在张力：{message}判定「通过」前请再核对。</span>
    </p>
  );
}

function DimensionRow(props: {
  code: string;
  title: string;
  prompt: string;
  verdict: FilterVerdict;
  conflict?: string;
  glossary: readonly GlossaryTerm[];
  onSelect: (next: FilterVerdict) => void;
}) {
  return (
    <div className="-mx-6 flex flex-col justify-between gap-4 px-6 py-5 transition-colors duration-150 ease-[var(--ease-kanon)] first:pt-1 last:pb-1 hover:bg-canvas/40 @md:-mx-7 @md:px-7 @3xl:flex-row @3xl:items-center @3xl:gap-8">
      <div className="flex min-w-0 items-baseline gap-3.5">
        <span className="w-5 shrink-0 font-figure text-xs text-ink-muted tabular-nums">
          {props.code}
        </span>
        <div className="min-w-0">
          <div className="text-reading font-semibold tracking-[-0.01em] text-ink-primary">
            <GlossaryText text={props.title} terms={props.glossary} />
          </div>
          <div className="mt-1 text-sm leading-relaxed text-ink-secondary">
            <GlossaryText text={props.prompt} terms={props.glossary} />
          </div>
          {props.conflict ? <EvidenceConflictNote message={props.conflict} /> : null}
        </div>
      </div>
      <ButtonGroup
        ariaLabel={`${props.title} 判定`}
        equalWidth
        className="shrink-0 self-start @3xl:self-center"
      >
        {VERDICTS.map((opt) => (
          <ButtonGroupItem
            key={opt.id}
            tone={opt.tone}
            showDot
            selected={props.verdict === opt.id}
            onClick={() => props.onSelect(opt.id)}
          >
            {opt.label}
          </ButtonGroupItem>
        ))}
      </ButtonGroup>
    </div>
  );
}

export function DimensionsCard({
  filter,
  annuals,
  glossary,
  onSelect,
}: {
  filter: BusinessFilter;
  annuals: readonly SecAnnualFinancial[];
  glossary: readonly GlossaryTerm[];
  onSelect: (key: FilterKey, v: FilterVerdict) => void;
}) {
  const conflicts = useMemo(
    () => new Map(detectBusinessFilterConflicts(filter, annuals).map((c) => [c.key, c.message])),
    [filter, annuals],
  );
  return (
    <Card className="divide-y divide-hairline px-6 py-4 @md:px-7">
      {DIMENSIONS.map(({ key, code, title, prompt }) => (
        <DimensionRow
          key={key}
          code={code}
          title={title}
          prompt={prompt}
          verdict={filter[key]}
          conflict={conflicts.get(key as EvidenceCheckedKey)}
          glossary={glossary}
          onSelect={(v) => onSelect(key, v)}
        />
      ))}
    </Card>
  );
}

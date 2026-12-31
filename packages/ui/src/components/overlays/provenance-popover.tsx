"use client";

import { Popover } from "@heroui/react";
import type { ReactNode } from "react";
import { cn } from "../../lib/cn";

export interface ProvenancePopoverProps {
  children: ReactNode;
  sourceLabel: string;
  triggerLabel?: string;
  rows?: readonly { label: string; value: string }[];
  note?: string;
  periodLabel?: string;
  xbrlTag?: string;
  formula?: string;
  fxNote?: string;
  asOf?: string;
  secUrl?: string;
  className?: string;
}

function ProvenanceMetaRow({ label, value }: { label: string; value?: string }) {
  if (!value) return null;
  return (
    <div className="flex justify-between gap-3">
      <dt className="shrink-0 text-ink-muted">{label}</dt>
      <dd className="min-w-0 break-words text-right font-figure text-ink-primary tabular-nums">
        {value}
      </dd>
    </div>
  );
}

function ProvenanceDialogBody(p: Omit<ProvenancePopoverProps, "children" | "className">) {
  return (
    <Popover.Dialog className="p-3.5 focus:outline-none">
      <Popover.Arrow />
      <Popover.Heading className="border-b border-hairline pb-2 text-xs font-semibold text-ink-primary">
        {p.rows ? p.sourceLabel : `数据来源 · ${p.sourceLabel}`}
      </Popover.Heading>
      <dl className="mt-2 space-y-1.5 text-xs leading-relaxed text-ink-secondary">
        {p.rows?.map((r) => (
          <ProvenanceMetaRow key={r.label} {...r} />
        ))}
        <ProvenanceMetaRow label="报告期" value={p.periodLabel} />
        <ProvenanceMetaRow label="XBRL" value={p.xbrlTag} />
        <ProvenanceMetaRow label="口径" value={p.formula} />
        <ProvenanceMetaRow label="汇率" value={p.fxNote} />
        <ProvenanceMetaRow label="截止" value={p.asOf} />
      </dl>
      {p.note ? (
        <p className="kanon-scroll-thin mt-3 max-h-[38dvh] overflow-y-auto whitespace-pre-line border-t border-hairline pt-2 text-xs leading-relaxed text-ink-secondary [overflow-wrap:anywhere]">
          {p.note}
        </p>
      ) : null}
      {p.secUrl ? (
        <a
          href={p.secUrl}
          target="_blank"
          rel="noreferrer"
          className="mt-2.5 inline-flex items-center gap-1 border-t border-hairline pt-2 text-xs font-medium text-accent-coral transition-colors duration-150 ease-[var(--ease-kanon)] hover:text-ink-primary"
        >
          打开 SEC 原文 ↗
        </a>
      ) : null}
    </Popover.Dialog>
  );
}

export function ProvenancePopover({ children, className, ...meta }: ProvenancePopoverProps) {
  return (
    <Popover>
      <Popover.Trigger<"button">
        aria-label={meta.triggerLabel}
        render={(props) => <button {...props} type="button" />}
        className={cn(
          "inline-flex cursor-pointer items-center rounded-badge decoration-strong/70 decoration-dotted underline-offset-4 hover:text-accent-coral hover:underline focus-visible:outline-none focus-visible:ring-[1.5px] focus-visible:ring-accent-coral/70",
          className,
        )}
      >
        {children}
      </Popover.Trigger>
      <Popover.Content
        placement="top"
        offset={8}
        className="kanon-glass-card z-50 max-w-[min(20rem,calc(100vw-2rem))] rounded-panel"
      >
        <ProvenanceDialogBody {...meta} />
      </Popover.Content>
    </Popover>
  );
}

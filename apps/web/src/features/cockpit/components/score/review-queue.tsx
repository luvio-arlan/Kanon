"use client";

import {
  DIAGNOSIS_DIMENSION_LABEL,
  DIAGNOSIS_SEVERITY_LABEL,
  type ReviewQueueItem,
} from "@kanon/core";
import { Button, cn } from "@kanon/ui";
import { IconArrowRight } from "@tabler/icons-react";
import Link from "next/link";
import { type CSSProperties, useState } from "react";
import { diagnosisStateTone } from "@/shared/components/diagnosis-state";

const INITIAL_ROWS = 5;
export const REVIEW_QUEUE_ID = "review-queue";

function QueueBasis({ item }: { item: ReviewQueueItem }) {
  const basis = item.finding.basis.slice(0, 2);
  if (basis.length === 0) return null;
  return (
    <span className="font-figure text-xs text-ink-muted tabular-nums">
      {basis.map((b) => `${b.label} ${b.value}`).join(" · ")}
    </span>
  );
}

function QueueRow({ item, voice }: { item: ReviewQueueItem; voice: number }) {
  const { finding } = item;
  const dimension = DIAGNOSIS_DIMENSION_LABEL[finding.dimension];
  return (
    <li
      style={{ "--voice": voice } as CSSProperties}
      className="kanon-voice group/queue relative grid grid-cols-[52px_minmax(0,1fr)] items-baseline gap-x-4 gap-y-1 px-3 py-3.5 transition-colors duration-150 ease-[var(--ease-kanon)] hover:bg-muted/60 @4xl:grid-cols-[52px_minmax(0,1.1fr)_minmax(0,1fr)_auto]"
    >
      <span className={cn("text-xs", diagnosisStateTone(finding.severity))}>
        {DIAGNOSIS_SEVERITY_LABEL[finding.severity]}
      </span>
      <div className="min-w-0">
        <p className="text-sm font-medium text-ink-primary">
          <span className="mr-2 font-mono text-xs font-normal text-ink-muted">{item.ticker}</span>
          {finding.title}
        </p>
        <QueueBasis item={item} />
      </div>
      <p className="col-start-2 text-xs leading-relaxed text-ink-secondary @4xl:col-start-auto">
        {finding.nextCheck}
      </p>
      <Link
        href={`/thesis/${item.thesisId}?step=${finding.step}`}
        aria-label={`去核对 ${item.ticker} 的${dimension}`}
        className="col-start-2 inline-flex items-center gap-1 whitespace-nowrap text-xs font-medium text-ink-primary after:absolute after:inset-0 after:content-[''] focus-visible:outline-none focus-visible:after:rounded-control focus-visible:after:ring-[1.5px] focus-visible:after:ring-accent-coral/70 @4xl:col-start-auto"
      >
        去核对{item.otherCount > 0 ? `（另 ${item.otherCount} 项）` : ""}
        <IconArrowRight
          size={13}
          stroke={1.5}
          className="transition-transform duration-150 ease-[var(--ease-kanon)] group-hover/queue:translate-x-0.5"
        />
      </Link>
    </li>
  );
}

export function ReviewQueue({ queue }: { queue: readonly ReviewQueueItem[] }) {
  const [expanded, setExpanded] = useState(false);
  if (queue.length === 0) return null;
  const visible = expanded ? queue : queue.slice(0, INITIAL_ROWS);
  const hidden = queue.length - visible.length;
  return (
    <section
      id={REVIEW_QUEUE_ID}
      aria-labelledby={`${REVIEW_QUEUE_ID}-title`}
      className="@container -mx-3 scroll-mt-6 pt-8"
    >
      <div className="flex items-baseline justify-between gap-4 px-3 pb-2.5">
        <h2 id={`${REVIEW_QUEUE_ID}-title`} className="text-base font-semibold text-ink-primary">
          待复核
          <span className="ml-2 font-figure text-sm font-normal text-ink-muted tabular-nums">
            {queue.length}
          </span>
        </h2>
        <span className="text-xs text-ink-muted">先看冲突，再看缺依据；同级按仓位排序</span>
      </div>
      <ul className="divide-y divide-hairline border-y border-hairline">
        {visible.map((item, index) => (
          <QueueRow key={item.thesisId} item={item} voice={index + 3} />
        ))}
      </ul>
      {hidden > 0 ? (
        <Button variant="ghost" size="sm" className="mt-2" onClick={() => setExpanded(true)}>
          展开其余 {hidden} 家
        </Button>
      ) : null}
    </section>
  );
}

import { getResearchStepMeta, type ResearchStepId } from "@kanon/core";
import { cn } from "@kanon/ui";
import type { ReactNode } from "react";

export const SAMPLE_SECTION = "px-5 py-9 sm:px-10 sm:py-12";
export const SAMPLE_COLUMNS = "grid gap-x-10 gap-y-6 lg:grid-cols-[11rem_minmax(0,1fr)]";
export const SAMPLE_BODY = "text-reading leading-[1.75] text-ink-secondary";
export const SAMPLE_ITEM_TITLE = "text-reading font-semibold leading-[1.6] text-ink-primary";
export const SAMPLE_META = "text-xs text-ink-muted";

export function SampleHeading({ id, children }: { id?: string; children: ReactNode }) {
  return (
    <h2 id={id} className="text-xl font-semibold leading-snug tracking-[-0.02em] text-ink-primary">
      {children}
    </h2>
  );
}

export function SampleStep(p: { step: ResearchStepId; children: ReactNode }) {
  const meta = getResearchStepMeta(p.step);
  const headingId = `sample-step-${p.step}`;
  return (
    <section
      aria-labelledby={headingId}
      data-voice={p.step}
      className={cn(SAMPLE_SECTION, SAMPLE_COLUMNS)}
    >
      <header className="flex items-center gap-3.5 lg:flex-col lg:items-start lg:gap-3">
        <span
          aria-hidden="true"
          className="inline-flex size-10 shrink-0 items-center justify-center rounded-control bg-voice-soft font-figure text-xl font-medium tabular-nums text-voice"
        >
          {meta.step}
        </span>
        <div>
          <SampleHeading id={headingId}>{meta.short}</SampleHeading>
          <p className={cn(SAMPLE_META, "mt-1")}>{meta.question}</p>
        </div>
      </header>
      <div className="min-w-0 space-y-8">{p.children}</div>
    </section>
  );
}

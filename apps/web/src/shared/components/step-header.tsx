import { getResearchStepMeta, type ResearchStepId } from "@kanon/core";
import type { ReactNode } from "react";

export function StepHeader(p: { step: ResearchStepId; status?: ReactNode; children?: ReactNode }) {
  const meta = getResearchStepMeta(p.step);
  return (
    <header
      data-voice={p.step}
      className="flex flex-wrap items-end justify-between gap-x-8 gap-y-5 pb-2"
    >
      <div className="flex min-w-0 items-start gap-5">
        <span
          aria-hidden="true"
          className="mt-1 hidden h-14 w-14 shrink-0 items-center justify-center rounded-card bg-voice-soft font-figure text-2xl font-medium tabular-nums tracking-[-0.04em] text-voice @3xl:inline-flex"
        >
          {meta.step}
        </span>
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-x-3.5 gap-y-2">
            <h1 className="text-step-title font-semibold leading-tight tracking-[-0.03em] text-ink-primary">
              {meta.title}
            </h1>
            {p.status}
          </div>
          <p className="mt-1.5 text-reading text-ink-secondary">{meta.question}</p>
        </div>
      </div>
      {p.children ? (
        <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2.5">{p.children}</div>
      ) : null}
    </header>
  );
}

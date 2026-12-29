"use client";

import { getResearchStepMeta, type ResearchStepId } from "@kanon/core";
import { createContext, type ReactNode, useContext } from "react";

const StepAddendumContext = createContext<ReactNode>(null);

export const StepAddendumProvider = StepAddendumContext.Provider;

export function StepHeader(p: { step: ResearchStepId; status?: ReactNode; children?: ReactNode }) {
  const meta = getResearchStepMeta(p.step);
  const addendum = useContext(StepAddendumContext);
  return (
    <div className="space-y-6">
      <header
        data-voice={p.step}
        className="flex flex-wrap items-end justify-between gap-x-8 gap-y-4"
      >
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-x-3.5 gap-y-2">
            <h1 className="flex items-baseline gap-3 text-step-title font-semibold leading-tight tracking-[-0.025em] text-ink-primary @3xl:text-display-sm">
              <span aria-hidden="true" className="font-figure font-medium text-voice tabular-nums">
                {meta.step}
              </span>
              {meta.title}
            </h1>
            {p.status}
          </div>
          <p className="mt-1.5 text-reading text-ink-secondary">{meta.question}</p>
        </div>
        {p.children ? (
          <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2">{p.children}</div>
        ) : null}
      </header>
      {addendum}
    </div>
  );
}

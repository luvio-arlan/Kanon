"use client";

import type { CrossCheck, GlossaryTerm, InboundCrossCheck, ThesisSummary } from "@kanon/core";
import { Card } from "@kanon/ui";
import { StepHeader } from "@/shared/components/step-header";
import { AddCrossCheckForm, CrossCheckItemCard } from "./cross-check-editor";
import { InboundCrossChecksPanel } from "./sec/inbound-cross-checks-panel";
import { StepThreeFactsBody, StepThreeSheets, StepThreeSourcesBody } from "./step-three/sections";
import { type StepFirstPrinciplesProps, useStepThreeState } from "./step-three/state";

export type { StepFirstPrinciplesProps };

function CrossCheckListSection(props: {
  checks: readonly CrossCheck[];
  linkableTheses: readonly ThesisSummary[];
  hypotheses: StepFirstPrinciplesProps["thesis"]["hypotheses"];
  glossary: readonly GlossaryTerm[];
  onCycle: (id: string) => void;
  onLinkHypothesis: (id: string, hypothesisId: string | null) => void;
  onDelete: (id: string) => void;
  onAdd: (next: CrossCheck) => void;
  inbound: readonly InboundCrossCheck[];
}) {
  const settled = props.checks.filter((c) => c.alignment !== "pending").length;
  return (
    <section aria-labelledby="cross-checks-title" className="space-y-4">
      <div className="flex items-baseline justify-between gap-3">
        <h2
          id="cross-checks-title"
          className="text-reading font-semibold tracking-[-0.015em] text-ink-primary"
        >
          产业链互证
        </h2>
        <span className="font-figure text-xs text-ink-muted tabular-nums">
          已核对 {settled}/{props.checks.length}
        </span>
      </div>
      {props.checks.length > 0 ? (
        <Card className="divide-y divide-hairline overflow-hidden">
          {props.checks.map((cc) => (
            <CrossCheckItemCard
              key={cc.id}
              cc={cc}
              glossary={props.glossary}
              hypotheses={props.hypotheses}
              onCycleAlignment={() => props.onCycle(cc.id)}
              onLinkHypothesis={(hypId) => props.onLinkHypothesis(cc.id, hypId)}
              onDelete={() => props.onDelete(cc.id)}
            />
          ))}
        </Card>
      ) : null}
      <AddCrossCheckForm
        linkableTheses={props.linkableTheses}
        hypotheses={props.hypotheses}
        onAdd={props.onAdd}
      />
      <InboundCrossChecksPanel items={props.inbound} />
    </section>
  );
}

export function StepFirstPrinciples(props: StepFirstPrinciplesProps) {
  const s = useStepThreeState(props);
  const linkable = (props.allTheses ?? []).filter((t) => t.id !== props.thesis.id);
  return (
    <div className="space-y-6">
      <StepHeader step={3} />
      <StepThreeFactsBody props={props} s={s} />
      <CrossCheckListSection
        checks={s.d.draft}
        inbound={props.inboundCrossChecks ?? []}
        linkableTheses={linkable}
        hypotheses={props.thesis.hypotheses}
        glossary={props.glossary}
        onCycle={s.cycle}
        onLinkHypothesis={s.linkHyp}
        onDelete={(id) => s.d.setDraft((p) => p.filter((i) => i.id !== id))}
        onAdd={(next) => s.d.setDraft((p) => [...p, next])}
      />
      <StepThreeSourcesBody props={props} s={s} />
      <StepThreeSheets props={props} s={s} />
    </div>
  );
}

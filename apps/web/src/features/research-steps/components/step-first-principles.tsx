"use client";

import type { CrossCheck, GlossaryTerm, ThesisSummary } from "@kanon/core";
import { Card } from "@kanon/ui";
import { AddCrossCheckForm, CrossCheckItemCard } from "./cross-check-editor";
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
}) {
  return (
    <div className="space-y-4">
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
    </div>
  );
}

export function StepFirstPrinciples(props: StepFirstPrinciplesProps) {
  const s = useStepThreeState(props);
  const linkable = (props.allTheses ?? []).filter((t) => t.id !== props.thesis.id);
  return (
    <div className="space-y-6">
      <header className="border-b border-hairline pb-4">
        <h1 className="text-step-title font-semibold leading-tight tracking-[-0.025em] text-ink-primary">
          一阶资料印证
        </h1>
      </header>
      <StepThreeFactsBody props={props} s={s} />
      <CrossCheckListSection
        checks={s.d.draft}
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

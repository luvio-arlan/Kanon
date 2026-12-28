import type { StaticSampleDossier } from "@kanon/core";
import { cn } from "@kanon/ui";
import { SAMPLE_BODY, SAMPLE_ITEM_TITLE, SAMPLE_META, SampleStep } from "./sample-layout";

export function SampleDiscipline({ sample }: { sample: StaticSampleDossier }) {
  const entry = sample.thesis.disciplineEntries[0];
  return (
    <SampleStep step={5}>
      {entry ? (
        <dl className="space-y-6">
          <div>
            <dt className={SAMPLE_ITEM_TITLE}>离场条件</dt>
            <dd className={cn(SAMPLE_BODY, "mt-1")}>{entry.exitRule}</dd>
          </div>
          <div>
            <dt className={SAMPLE_ITEM_TITLE}>这次的决定</dt>
            <dd className={cn(SAMPLE_BODY, "mt-1")}>{entry.note}</dd>
          </div>
        </dl>
      ) : null}
      <ol className="divide-y divide-hairline border-t border-hairline">
        {sample.thesis.catalysts.map((catalyst) => (
          <li key={catalyst.id} className="py-6 last:pb-0">
            <h3 className={SAMPLE_ITEM_TITLE}>{catalyst.title}</h3>
            <p className={cn(SAMPLE_BODY, "mt-1")}>
              看{catalyst.verificationMetric}。{catalyst.note}
            </p>
            <p className={cn(SAMPLE_META, "mt-2.5")}>{catalyst.dateLabel}</p>
          </li>
        ))}
      </ol>
    </SampleStep>
  );
}

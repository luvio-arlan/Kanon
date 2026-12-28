import type { StaticSampleDossier } from "@kanon/core";
import { Badge } from "@kanon/ui";
import { SAMPLE_BODY, SAMPLE_ITEM_TITLE, SAMPLE_META, SampleStep } from "./sample-layout";

const HYPOTHESIS_META = {
  validated: { variant: "pass" as const, label: "已验证" },
  warning: { variant: "warn" as const, label: "预警" },
  watching: { variant: "titanium" as const, label: "观察" },
  invalidated: { variant: "warn" as const, label: "证伪" },
};

export function SampleBusiness({ sample }: { sample: StaticSampleDossier }) {
  const filter = sample.thesis.businessFilter;
  const rows = [
    { label: "价格里有什么", text: filter.consensusView },
    { label: "我的不同看法", text: filter.variantPerception },
    { label: "生意质量", text: filter.notes },
    { label: "最可能怎么错", text: filter.preMortem },
  ];
  return (
    <SampleStep step={1}>
      <dl className="space-y-6">
        {rows.map((row) => (
          <div key={row.label}>
            <dt className={SAMPLE_ITEM_TITLE}>{row.label}</dt>
            <dd className={`${SAMPLE_BODY} mt-1`}>{row.text}</dd>
          </div>
        ))}
      </dl>
      <blockquote className="rounded-card bg-voice-soft px-6 py-5">
        <p className={SAMPLE_META}>还没有答案的问题</p>
        <p className={`${SAMPLE_ITEM_TITLE} mt-1`}>{filter.keyDebate}</p>
      </blockquote>
    </SampleStep>
  );
}

export function SampleHypotheses({ sample }: { sample: StaticSampleDossier }) {
  return (
    <SampleStep step={2}>
      <ol className="divide-y divide-hairline">
        {sample.thesis.hypotheses.map((hypothesis) => {
          const meta = HYPOTHESIS_META[hypothesis.status];
          return (
            <li key={hypothesis.id} className="py-6 first:pt-0 last:pb-0">
              <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
                <h3 className={SAMPLE_ITEM_TITLE}>{hypothesis.title}</h3>
                <Badge variant={meta.variant}>{meta.label}</Badge>
              </div>
              <p className={`${SAMPLE_BODY} mt-1`}>{hypothesis.note}</p>
              <p className={`${SAMPLE_META} mt-2.5`}>
                检验标准：{hypothesis.metricLabel}{" "}
                <span className="font-figure tabular-nums">{hypothesis.threshold}</span>
              </p>
            </li>
          );
        })}
      </ol>
    </SampleStep>
  );
}

import {
  DIAGNOSIS_SEVERITY_LABEL,
  type DiagnosisFinding,
  diagnoseThesis,
  type StaticSampleDossier,
} from "@kanon/core";
import { cn } from "@kanon/ui";
import { DiagnosisDimensionCell } from "@/shared/components/diagnosis-dimension-cell";
import { diagnosisStateTone, formatBasisValue } from "@/shared/components/diagnosis-state";
import {
  SAMPLE_BODY,
  SAMPLE_ITEM_TITLE,
  SAMPLE_META,
  SAMPLE_SECTION,
  SampleHeading,
} from "./sample-layout";

function SampleFinding({ finding, ticker }: { finding: DiagnosisFinding; ticker: string }) {
  return (
    <li className="py-6 last:pb-0">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h3 className={SAMPLE_ITEM_TITLE}>{finding.title}</h3>
        <span className={cn("text-xs", diagnosisStateTone(finding.severity))}>
          {DIAGNOSIS_SEVERITY_LABEL[finding.severity]}
        </span>
      </div>
      <p className={cn(SAMPLE_BODY, "mt-1")}>下一步：{finding.nextCheck}。</p>
      <p className={cn(SAMPLE_META, "mt-2.5 font-figure tabular-nums")}>
        {finding.basis.map((b) => `${b.label} ${formatBasisValue(b, ticker)}`).join(" · ")}
      </p>
    </li>
  );
}

export function SampleDiagnosis({ sample }: { sample: StaticSampleDossier }) {
  const diagnosis = diagnoseThesis({
    thesis: sample.thesis,
    secSnapshot: sample.secSnapshot,
    today: sample.asOfDate,
  });
  return (
    <section aria-labelledby="sample-diagnosis" className={SAMPLE_SECTION}>
      <SampleHeading id="sample-diagnosis">五维诊断</SampleHeading>
      <p className={cn(SAMPLE_BODY, "mt-1")}>写完以后，卡农会按固定规则检查这份研究的漏洞。</p>
      <div className="@container mt-6">
        <div className="grid grid-cols-5 gap-1.5 @3xl:gap-2.5">
          {diagnosis.dimensions.map((report) => (
            <DiagnosisDimensionCell key={report.dimension} report={report} />
          ))}
        </div>
      </div>
      {diagnosis.findings.length > 0 ? (
        <ul className="mt-2 divide-y divide-hairline">
          {diagnosis.findings.map((finding) => (
            <SampleFinding key={finding.id} finding={finding} ticker={sample.thesis.ticker} />
          ))}
        </ul>
      ) : (
        <p className={cn(SAMPLE_BODY, "mt-6")}>已检查 {diagnosis.checked} 项，未见异常。</p>
      )}
    </section>
  );
}

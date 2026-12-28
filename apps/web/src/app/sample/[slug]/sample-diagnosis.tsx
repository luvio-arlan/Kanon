import {
  DIAGNOSIS_SEVERITY_LABEL,
  type DiagnosisFinding,
  diagnoseThesis,
  type StaticSampleDossier,
} from "@kanon/core";
import { DiagnosisMarks } from "@/shared/components/diagnosis-marks";
import { diagnosisStateTone } from "@/shared/components/diagnosis-state";
import { SAMPLE_SECTION } from "./sample-sections";

function SampleFinding({ finding }: { finding: DiagnosisFinding }) {
  return (
    <li className="grid grid-cols-[52px_minmax(0,1fr)] gap-x-3 gap-y-1 py-3.5 text-xs sm:grid-cols-[52px_minmax(0,1.2fr)_minmax(0,1fr)]">
      <span className={diagnosisStateTone(finding.severity)}>
        {DIAGNOSIS_SEVERITY_LABEL[finding.severity]}
      </span>
      <div className="min-w-0">
        <p className="font-medium text-ink-primary">{finding.title}</p>
        <p className="mt-0.5 font-figure text-ink-muted tabular-nums">
          {finding.basis.map((b) => `${b.label} ${b.value}`).join(" · ")}
        </p>
      </div>
      <p className="col-start-2 leading-relaxed text-ink-secondary sm:col-start-auto">
        {finding.nextCheck}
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
      <div className="mb-3 flex items-end justify-between gap-4">
        <h2 id="sample-diagnosis" className="text-base font-semibold text-ink-primary">
          五维诊断
        </h2>
        <DiagnosisMarks diagnosis={diagnosis} />
      </div>
      {diagnosis.findings.length > 0 ? (
        <ul className="divide-y divide-hairline border-t border-hairline">
          {diagnosis.findings.map((finding) => (
            <SampleFinding key={finding.id} finding={finding} />
          ))}
        </ul>
      ) : (
        <p className="text-xs text-ink-muted">已检查 {diagnosis.checked} 项，未见异常。</p>
      )}
    </section>
  );
}

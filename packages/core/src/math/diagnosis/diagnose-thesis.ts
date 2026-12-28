import { diagnoseAccounting } from "./accounting-rules";
import {
  DIAGNOSIS_DIMENSION_LABEL,
  type DiagnosisDimension,
  type DiagnosisDimensionReport,
  type DiagnosisFinding,
  type DiagnosisInput,
  type DiagnosisRuleOutput,
  type DiagnosisSeverity,
  type DiagnosisState,
  type ThesisDiagnosis,
} from "./diagnosis-types";
import { diagnoseDiscipline } from "./discipline-rules";
import { diagnoseEvidence } from "./evidence-rules";
import { diagnoseJudgement } from "./judgement-rules";
import { diagnoseValuation } from "./valuation-rules";

const RULES: ReadonlyArray<{
  dimension: DiagnosisDimension;
  run: (input: DiagnosisInput) => DiagnosisRuleOutput;
}> = [
  { dimension: "judgement", run: diagnoseJudgement },
  { dimension: "evidence", run: diagnoseEvidence },
  { dimension: "valuation", run: diagnoseValuation },
  { dimension: "accounting", run: diagnoseAccounting },
  { dimension: "discipline", run: diagnoseDiscipline },
];

const SEVERITY_ORDER: readonly DiagnosisSeverity[] = ["breach", "gap", "watch"];

export function compareDiagnosisSeverity(a: DiagnosisSeverity, b: DiagnosisSeverity): number {
  return SEVERITY_ORDER.indexOf(a) - SEVERITY_ORDER.indexOf(b);
}

function resolveState(output: DiagnosisRuleOutput): DiagnosisState {
  const worst = SEVERITY_ORDER.find((s) => output.findings.some((f) => f.severity === s));
  if (worst) return worst;
  return output.checked > 0 ? "clear" : "unknown";
}

function toReport(
  dimension: DiagnosisDimension,
  output: DiagnosisRuleOutput,
): DiagnosisDimensionReport {
  return {
    dimension,
    label: DIAGNOSIS_DIMENSION_LABEL[dimension],
    state: resolveState(output),
    findingCount: output.findings.length,
    checked: output.checked,
    skipped: output.skipped,
  };
}

function countSeverity(findings: readonly DiagnosisFinding[], severity: DiagnosisSeverity) {
  return findings.filter((f) => f.severity === severity).length;
}

export function diagnoseThesis(input: DiagnosisInput): ThesisDiagnosis {
  const outputs = RULES.map(({ dimension, run }) => ({ dimension, output: run(input) }));
  const findings = outputs
    .flatMap(({ output }) => output.findings)
    .sort((a, b) => compareDiagnosisSeverity(a.severity, b.severity));
  return {
    thesisId: input.thesis.id,
    ticker: input.thesis.ticker,
    findings,
    dimensions: outputs.map(({ dimension, output }) => toReport(dimension, output)),
    counts: {
      breach: countSeverity(findings, "breach"),
      gap: countSeverity(findings, "gap"),
      watch: countSeverity(findings, "watch"),
    },
    checked: outputs.reduce((sum, { output }) => sum + output.checked, 0),
    skipped: outputs.flatMap(({ output }) => output.skipped),
  };
}

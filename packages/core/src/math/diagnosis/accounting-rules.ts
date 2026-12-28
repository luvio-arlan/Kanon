import { analyzeSecForensics, type ForensicRedFlag } from "../sec-forensics";
import type { DiagnosisFinding, DiagnosisInput, DiagnosisRuleOutput } from "./diagnosis-types";

const FORENSIC_CHECKS = 6;

function flagFinding(flag: ForensicRedFlag, fiscalYear: string): DiagnosisFinding {
  return {
    id: `forensic-${flag.id}`,
    dimension: "accounting",
    severity: flag.severity === "fail" ? "breach" : "watch",
    title: flag.label,
    basis: [{ label: fiscalYear, value: flag.detail }],
    source: `${fiscalYear} 年度披露`,
    nextCheck: "回到附注核对口径，再决定是否调整盈利质量假设",
    question: `${fiscalYear} 的「${flag.label}」是口径差异还是经营变化，附注里怎么解释？`,
    step: 3,
  };
}

export function diagnoseAccounting(input: DiagnosisInput): DiagnosisRuleOutput {
  if (input.secSnapshot === undefined)
    return {
      findings: [],
      checked: 0,
      skipped: [{ check: "会计质量", reason: "进入档案后对照财报" }],
    };
  const report = analyzeSecForensics(
    input.secSnapshot?.annuals ?? [],
    input.secSnapshot?.quarterlies ?? [],
  );
  if (!report)
    return {
      findings: [],
      checked: 0,
      skipped: [{ check: "会计质量", reason: "尚未同步年度财报" }],
    };
  return {
    findings: report.redFlags.map((flag) => flagFinding(flag, report.latestFiscalYear)),
    checked: Math.max(0, FORENSIC_CHECKS - report.unavailableChecks.length),
    skipped: report.unavailableChecks.map((check) => ({ check, reason: "披露中缺少所需科目" })),
  };
}

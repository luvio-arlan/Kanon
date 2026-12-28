import type { SecSnapshot, ThesisDetail } from "../../schemas/research";
import type { ResearchStepId } from "../research-readiness";

export type DiagnosisDimension =
  | "judgement"
  | "evidence"
  | "valuation"
  | "accounting"
  | "discipline";

export type DiagnosisSeverity = "breach" | "gap" | "watch";

export interface DiagnosisBasis {
  label: string;
  value: string;
  amount?: number;
}

export interface DiagnosisFinding {
  id: string;
  dimension: DiagnosisDimension;
  severity: DiagnosisSeverity;
  title: string;
  basis: readonly DiagnosisBasis[];
  source: string;
  nextCheck: string;
  question: string;
  step: ResearchStepId;
}

export interface DiagnosisSkipped {
  check: string;
  reason: string;
}

export interface DiagnosisRuleOutput {
  findings: readonly DiagnosisFinding[];
  checked: number;
  skipped: readonly DiagnosisSkipped[];
}

export interface DiagnosisInput {
  thesis: ThesisDetail;
  secSnapshot?: SecSnapshot | null;
  today: string;
}

export type DiagnosisState = DiagnosisSeverity | "clear" | "unknown";

export interface DiagnosisDimensionReport {
  dimension: DiagnosisDimension;
  label: string;
  state: DiagnosisState;
  findingCount: number;
  checked: number;
  skipped: readonly DiagnosisSkipped[];
}

export interface ThesisDiagnosis {
  thesisId: string;
  ticker: string;
  findings: readonly DiagnosisFinding[];
  dimensions: readonly DiagnosisDimensionReport[];
  counts: Record<DiagnosisSeverity, number>;
  checked: number;
  skipped: readonly DiagnosisSkipped[];
}

export const DIAGNOSIS_DIMENSION_LABEL: Record<DiagnosisDimension, string> = {
  judgement: "判断",
  evidence: "证据",
  valuation: "估值",
  accounting: "会计",
  discipline: "纪律",
};

export const DIAGNOSIS_SEVERITY_LABEL: Record<DiagnosisSeverity, string> = {
  breach: "已冲突",
  gap: "缺依据",
  watch: "需留意",
};

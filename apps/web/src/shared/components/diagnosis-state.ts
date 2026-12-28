import {
  DIAGNOSIS_SEVERITY_LABEL,
  type DiagnosisBasis,
  type DiagnosisDimension,
  type DiagnosisState,
  resolveThesisCurrency,
} from "@kanon/core";
import { formatMoney } from "@kanon/ui";

export const DIAGNOSIS_VOICE: Record<DiagnosisDimension, number> = {
  judgement: 1,
  accounting: 2,
  evidence: 3,
  valuation: 4,
  discipline: 5,
};

const STATE_LABEL: Record<DiagnosisState, string> = {
  ...DIAGNOSIS_SEVERITY_LABEL,
  clear: "未见异常",
  unknown: "未检查",
};

const STATE_TEXT: Record<DiagnosisState, string> = {
  breach: "text-status-fail font-semibold",
  gap: "text-status-warn font-medium",
  watch: "text-ink-primary",
  clear: "text-ink-muted",
  unknown: "text-ink-muted",
};

export function formatBasisValue(basis: DiagnosisBasis, ticker: string): string {
  if (basis.amount === undefined) return basis.value;
  return formatMoney(basis.amount, resolveThesisCurrency({ ticker }));
}

export function diagnosisStateLabel(state: DiagnosisState): string {
  return STATE_LABEL[state];
}

export function diagnosisStateTone(state: DiagnosisState): string {
  return STATE_TEXT[state];
}

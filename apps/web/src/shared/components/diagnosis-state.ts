import { DIAGNOSIS_SEVERITY_LABEL, type DiagnosisState } from "@kanon/core";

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

export function diagnosisStateLabel(state: DiagnosisState): string {
  return STATE_LABEL[state];
}

export function diagnosisStateTone(state: DiagnosisState): string {
  return STATE_TEXT[state];
}

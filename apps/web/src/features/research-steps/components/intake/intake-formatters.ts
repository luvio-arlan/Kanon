import type {
  IntakeAdoptTarget,
  IntakeBasis,
  IntakeCandidate,
  IntakeCandidateStatus,
  IntakeMetric,
  IntakeSourceKind,
} from "@kanon/core";
import { formatPct } from "@kanon/core";
import { formatMoney } from "@kanon/ui";

export const INTAKE_SOURCE_OPTIONS: ReadonlyArray<{ id: IntakeSourceKind; label: string }> = [
  { id: "hkex_pdf", label: "港股年报 PDF" },
  { id: "earnings_transcript", label: "授权纪要" },
  { id: "filing_text", label: "公告原文" },
];

export const INTAKE_TARGET_OPTIONS: ReadonlyArray<{ id: IntakeAdoptTarget; label: string }> = [
  { id: "research_note", label: "研究纪要" },
  { id: "guidance_commitment", label: "管理层指引" },
  { id: "manual_financial", label: "个人财报" },
];

export const INTAKE_METRIC_LABELS: Readonly<Record<IntakeMetric, string>> = {
  revenue: "营收",
  gross_profit: "毛利",
  gross_margin: "毛利率",
  operating_income: "营业利润",
  operating_margin: "营业利润率",
  net_income: "净利润",
  diluted_eps: "摊薄 EPS",
  free_cash_flow: "自由现金流",
  capex: "资本开支",
  cash: "现金及等价物",
  total_debt: "总债务",
  guidance: "管理层指引",
  custom: "自定义指标",
};

export const INTAKE_BASIS_LABELS: Readonly<Record<IntakeBasis, string>> = {
  ifrs: "IFRS",
  non_ifrs: "Non-IFRS",
  gaap: "GAAP",
  non_gaap: "Non-GAAP",
  unspecified: "未注明口径",
};

export const INTAKE_STATUS_META: Readonly<
  Record<
    IntakeCandidateStatus,
    { label: string; variant: "pass" | "warn" | "titanium" | "default" }
  >
> = {
  ready: { label: "可采纳", variant: "pass" },
  ambiguous: { label: "存歧义", variant: "warn" },
  adopted: { label: "已采纳", variant: "titanium" },
  rejected: { label: "已忽略", variant: "default" },
};

export const INTAKE_TARGET_LABELS: Readonly<Record<IntakeAdoptTarget, string>> = {
  research_note: "研究纪要",
  guidance_commitment: "管理层指引",
  manual_financial: "个人财报",
};

export function formatIntakeCandidateValue(cand: IntakeCandidate): string {
  if (cand.value === null) return "—";
  if (cand.unit === "pct") return `${formatPct(cand.value)}`;
  if (cand.unit === "per_share") {
    return `${formatMoney(cand.value, cand.currency, { maximumFractionDigits: 2 })}/股`;
  }
  const abs = Math.abs(cand.value);
  if (abs >= 1e9) return formatMoney(cand.value, cand.currency, { scale: "B" });
  if (abs >= 1e6) return formatMoney(cand.value, cand.currency, { scale: "M" });
  return formatMoney(cand.value, cand.currency);
}

export function formatIntakeLocation(cand: IntakeCandidate): string {
  return `[${cand.docVersion} · P.${cand.page} · ${cand.tableOrRow}]`;
}

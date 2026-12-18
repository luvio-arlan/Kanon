import type {
  EarningsComparisonItem,
  EarningsDeltaVerdict,
  EarningsFiscalPeriod,
  EarningsHypothesisDelta,
  EarningsSourceStage,
} from "@kanon/core";
import { formatPct } from "@kanon/core";
import type { ButtonGroupTone } from "@kanon/ui";

export const STAGE_ORDER: readonly EarningsSourceStage[] = [
  "press_release",
  "filing_10q_10k",
  "restatement",
];

export const STAGE_LABEL: Record<EarningsSourceStage, string> = {
  press_release: "新闻稿",
  filing_10q_10k: "10-Q / 10-K",
  restatement: "重述",
};

export const STAGE_RANK: Record<EarningsSourceStage, number> = {
  press_release: 1,
  filing_10q_10k: 2,
  restatement: 3,
};

export function nextAvailableStage(stage: EarningsSourceStage): EarningsSourceStage | null {
  if (stage === "press_release") return "filing_10q_10k";
  if (stage === "filing_10q_10k") return "restatement";
  return null;
}

export const VERDICT_ORDER: readonly EarningsDeltaVerdict[] = [
  "upgrade",
  "downgrade",
  "maintain",
  "dissent",
];

export const VERDICT_META: Record<
  EarningsDeltaVerdict,
  { label: string; badge: "pass" | "fail" | "default" | "warn"; tone: ButtonGroupTone }
> = {
  upgrade: { label: "上调", badge: "pass", tone: "pass" },
  downgrade: { label: "下调", badge: "fail", tone: "fail" },
  maintain: { label: "维持原判", badge: "default", tone: "neutral" },
  dissent: { label: "保留少数异议", badge: "warn", tone: "warn" },
};

export const GUIDANCE_VERDICT_ORDER: readonly EarningsComparisonItem["guidanceVerdict"][] = [
  "beat",
  "inline",
  "miss",
  "untracked",
];

export const GUIDANCE_VERDICT_LABEL: Record<EarningsComparisonItem["guidanceVerdict"], string> = {
  beat: "超预期",
  inline: "符合",
  miss: "低于预期",
  untracked: "未追踪",
};

export const GUIDANCE_VERDICT_BADGE: Record<
  EarningsComparisonItem["guidanceVerdict"],
  "pass" | "default" | "fail" | "titanium"
> = {
  beat: "pass",
  inline: "default",
  miss: "fail",
  untracked: "titanium",
};

export const GUIDANCE_VERDICT_TONE: Record<
  EarningsComparisonItem["guidanceVerdict"],
  ButtonGroupTone
> = {
  beat: "pass",
  inline: "neutral",
  miss: "fail",
  untracked: "neutral",
};

export const HYPOTHESIS_VERDICT_ORDER: readonly EarningsHypothesisDelta["verdict"][] = [
  "strengthened",
  "unchanged",
  "weakened",
];

export const HYPOTHESIS_VERDICT_META: Record<
  EarningsHypothesisDelta["verdict"],
  { label: string; tone: ButtonGroupTone }
> = {
  strengthened: { label: "强化", tone: "pass" },
  unchanged: { label: "持平", tone: "neutral" },
  weakened: { label: "削弱", tone: "warn" },
};

export const FISCAL_PERIODS: readonly EarningsFiscalPeriod[] = ["Q1", "Q2", "Q3", "Q4", "FY"];

const QUARTER_ORDER: readonly EarningsFiscalPeriod[] = ["Q1", "Q2", "Q3", "Q4"];

export function nextFiscalQuarter(
  latest: { fiscalYear: number; fiscalPeriod: EarningsFiscalPeriod } | null | undefined,
): { fiscalYear: string; fiscalPeriod: EarningsFiscalPeriod } {
  if (!latest) return { fiscalYear: "", fiscalPeriod: "Q1" };
  const idx = QUARTER_ORDER.indexOf(latest.fiscalPeriod);
  if (idx < 0 || idx === QUARTER_ORDER.length - 1) {
    return { fiscalYear: String(latest.fiscalYear + 1), fiscalPeriod: "Q1" };
  }
  return { fiscalYear: String(latest.fiscalYear), fiscalPeriod: QUARTER_ORDER[idx + 1] ?? "Q1" };
}

export function formatQuarterCode(fiscalYear: number, fiscalPeriod: EarningsFiscalPeriod): string {
  return `FY${String(fiscalYear).slice(-2)} ${fiscalPeriod}`;
}

export function formatIsoDate(iso: string | null): string {
  if (!iso) return "—";
  return iso.slice(0, 16).replace("T", " ");
}

export function formatSignedPct(pct: number): string {
  const sign = pct > 0 ? "+" : "";
  return `${sign}${formatPct(pct)}`;
}

export function formatOptionalNumber(value: number | null, unit?: string): string {
  if (value === null || !Number.isFinite(value)) return "—";
  const text = Number.isInteger(value) ? String(value) : value.toFixed(2);
  return unit ? `${text} ${unit}` : text;
}

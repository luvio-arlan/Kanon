export const MISSING_VALUE = "—";

const ODDS_DIGITS = 2;

function toFixedDigits(value: number, decimals: number): string {
  const digits = value.toLocaleString("en-US", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
    useGrouping: false,
  });
  return Number(digits) === 0 ? digits.replace("-", "") : digits;
}

export function formatOdds(ratio: number | null | undefined): string {
  if (typeof ratio !== "number" || !Number.isFinite(ratio) || ratio <= 0) return MISSING_VALUE;
  return `${toFixedDigits(ratio, ODDS_DIGITS)}×`;
}

function oddsSortValue(ratio: number | null | undefined): number {
  if (ratio === null) return Number.POSITIVE_INFINITY;
  return typeof ratio === "number" && Number.isFinite(ratio) ? ratio : Number.NEGATIVE_INFINITY;
}

export function compareOddsDesc(
  a: number | null | undefined,
  b: number | null | undefined,
): number {
  const av = oddsSortValue(a);
  const bv = oddsSortValue(b);
  if (av === bv) return 0;
  return av > bv ? -1 : 1;
}

export function isOddsAtLeast(ratio: number | null | undefined, min: number): boolean {
  return typeof ratio === "number" && Number.isFinite(ratio) && ratio >= min;
}

const STALE_MODEL_DRIFT = 0.5;

interface OddsInputs {
  currentPrice: number;
  modelPrice?: number;
  bear: { targetPrice: number };
  base: { targetPrice: number };
  bull: { targetPrice: number };
}

export function describeStaleModel(
  summary: Pick<OddsInputs, "currentPrice" | "modelPrice">,
): string | null {
  const { currentPrice, modelPrice } = summary;
  if (!modelPrice || modelPrice <= 0 || currentPrice <= 0) return null;
  const drift = currentPrice / modelPrice - 1;
  if (Math.abs(drift) <= STALE_MODEL_DRIFT) return null;
  const pct = Math.round(drift * 100);
  return `三情景按参考价 ${modelPrice} 设定，现价已偏离 ${pct > 0 ? "+" : ""}${pct}%，请复核`;
}

export type MissingOddsKind = "untouched" | "stale" | "no_upside" | "no_downside";

export const MISSING_ODDS_LABEL: Record<MissingOddsKind, string> = {
  untouched: "未设情景",
  stale: "待重估",
  no_upside: "中性无上行",
  no_downside: "下行未定义",
};

export function isUntouchedScenarioSet(summary: Pick<OddsInputs, "bear" | "base" | "bull">) {
  const { bear, base, bull } = summary;
  return [bear, bull].every((c) => Math.abs(c.targetPrice - base.targetPrice) < 0.005);
}

export function classifyMissingOdds(summary: OddsInputs): MissingOddsKind | null {
  if (isUntouchedScenarioSet(summary)) return "untouched";
  if (describeStaleModel(summary)) return "stale";
  if (summary.base.targetPrice <= summary.currentPrice) return "no_upside";
  if (summary.bear.targetPrice >= summary.currentPrice) return "no_downside";
  return null;
}

export function describeMissingOdds(summary: OddsInputs): string | null {
  const kind = classifyMissingOdds(summary);
  if (kind === "untouched") return "尚未设定三情景";
  if (kind === "stale") return describeStaleModel(summary);
  if (kind === "no_upside") {
    return summary.currentPrice === summary.base.targetPrice
      ? "现价等于中性目标"
      : "现价已高于中性目标";
  }
  if (kind === "no_downside") return "悲观目标不低于现价，下行未定义";
  return null;
}

export function comparableOdds(
  summary: OddsInputs & { riskRewardRatio: number | null },
): number | undefined {
  return classifyMissingOdds(summary) === null ? (summary.riskRewardRatio ?? undefined) : undefined;
}

export function summarizeScenarioTargets(
  summary: (OddsInputs & { riskRewardRatio: number | null }) | null,
): { baseTargetPrice: number | null; riskRewardRatio: number | null } {
  if (!summary || isUntouchedScenarioSet(summary)) {
    return { baseTargetPrice: null, riskRewardRatio: null };
  }
  return {
    baseTargetPrice: summary.base.targetPrice,
    riskRewardRatio: comparableOdds(summary) ?? null,
  };
}

export function isAttractiveOdds(summary: OddsInputs & { convictionZone: string }): boolean {
  return summary.convictionZone === "attractive" && classifyMissingOdds(summary) === null;
}

export function formatSummaryOdds(
  summary: OddsInputs & { riskRewardRatio: number | null },
  options?: { explainMissing: boolean },
): string {
  const kind = classifyMissingOdds(summary);
  const text = kind ? MISSING_VALUE : formatOdds(summary.riskRewardRatio);
  if (text !== MISSING_VALUE || !options?.explainMissing) return text;
  return `${text} ${kind ? MISSING_ODDS_LABEL[kind] : "数据不足"}`;
}

export function formatSampleRate(rate: number | null | undefined, sampleSize: number): string {
  if (sampleSize <= 0 || typeof rate !== "number" || !Number.isFinite(rate)) return MISSING_VALUE;
  return `${Math.round(rate)}%`;
}

export function formatPrice2(value: number | null | undefined): string {
  if (typeof value !== "number" || !Number.isFinite(value)) return "";
  return String(Math.round(value * 100) / 100);
}

const GROWTH_OUTLIER_PCT = 60;

export function isOutlierGrowthPct(pct: number | null | undefined): boolean {
  return typeof pct === "number" && Number.isFinite(pct) && Math.abs(pct) > GROWTH_OUTLIER_PCT;
}

export function formatFixedOrMissing(
  value: number | null | undefined,
  decimals: number,
  prefix = "",
): string {
  if (typeof value !== "number" || !Number.isFinite(value)) return MISSING_VALUE;
  return `${prefix}${toFixedDigits(value, decimals)}`;
}

export function formatWeightPct(value: number | null | undefined): string {
  return formatPct(value, typeof value === "number" && Number.isInteger(value) ? 0 : 1);
}

export function formatPct(
  value: number | null | undefined,
  decimals = 1,
  options?: { signed?: boolean; unit?: "%" | "pct" },
): string {
  if (typeof value !== "number" || !Number.isFinite(value)) return MISSING_VALUE;
  const digits = toFixedDigits(value, decimals);
  const sign = options?.signed && Number(digits) > 0 ? "+" : "";
  return `${sign}${digits}${options?.unit ?? "%"}`;
}

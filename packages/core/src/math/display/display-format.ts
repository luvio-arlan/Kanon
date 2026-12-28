export const MISSING_VALUE = "—";

const ODDS_DIGITS = 2;

function toFixedDigits(value: number, decimals: number): string {
  return value.toLocaleString("en-US", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
    useGrouping: false,
  });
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

export function describeMissingOdds(summary: OddsInputs): string | null {
  const stale = describeStaleModel(summary);
  if (stale) return stale;
  const { currentPrice, bear, base, bull } = summary;
  const flat = [bear, base, bull].every((c) => Math.abs(c.targetPrice - currentPrice) < 0.005);
  if (flat) return "尚未设定三情景";
  if (base.targetPrice <= currentPrice) return "现价已高于中性目标";
  if (bear.targetPrice >= currentPrice) return "悲观目标不低于现价，下行未定义";
  return null;
}

export function formatSummaryOdds(
  summary: OddsInputs & { riskRewardRatio: number | null },
): string {
  return describeMissingOdds(summary) === null
    ? formatOdds(summary.riskRewardRatio)
    : MISSING_VALUE;
}

export function isUntouchedScenarioSet(summary: OddsInputs): boolean {
  return describeMissingOdds(summary) === "尚未设定三情景";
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

export function formatPct(
  value: number | null | undefined,
  decimals = 1,
  options?: { signed?: boolean; unit?: "%" | "pct" },
): string {
  if (typeof value !== "number" || !Number.isFinite(value)) return MISSING_VALUE;
  const sign = options?.signed && value > 0 ? "+" : "";
  return `${sign}${toFixedDigits(value, decimals)}${options?.unit ?? "%"}`;
}

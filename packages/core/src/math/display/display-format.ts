export const MISSING_VALUE = "—";

const ODDS_DIGITS = 2;

export function formatOdds(ratio: number | null | undefined): string {
  if (typeof ratio !== "number" || !Number.isFinite(ratio) || ratio <= 0) return MISSING_VALUE;
  return `${ratio.toFixed(ODDS_DIGITS)}×`;
}

interface OddsInputs {
  currentPrice: number;
  bear: { targetPrice: number };
  base: { targetPrice: number };
  bull: { targetPrice: number };
}

export function describeMissingOdds(summary: OddsInputs): string | null {
  const { currentPrice, bear, base, bull } = summary;
  const flat = [bear, base, bull].every((c) => Math.abs(c.targetPrice - currentPrice) < 0.005);
  if (flat) return "尚未设定三情景";
  if (base.targetPrice <= currentPrice) return "现价已高于中性目标";
  if (bear.targetPrice >= currentPrice) return "悲观目标不低于现价，下行未定义";
  return null;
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

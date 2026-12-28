const CURRENCY_PREFIXES: Record<string, string> = {
  USD: "$",
  HKD: "HK$",
  CNY: "¥",
  JPY: "JP¥",
  EUR: "€",
  GBP: "£",
  CAD: "CA$",
  AUD: "AU$",
  CHF: "CHF ",
  TWD: "NT$",
  KRW: "₩",
  SGD: "S$",
};

export function currencyPrefix(currency: string | null | undefined = "USD"): string {
  const iso = (currency ?? "USD").trim().toUpperCase();
  return CURRENCY_PREFIXES[iso] ?? `${iso} `;
}

export type MoneyScale = "B" | "M";

function resolveMoneyScale(value: number, scale?: MoneyScale): { scaled: number; suffix: string } {
  if (scale === "B") return { scaled: value / 1e9, suffix: "B" };
  if (scale === "M") return { scaled: value / 1e6, suffix: "M" };
  return { scaled: value, suffix: "" };
}

function resolveFractionDigits(iso: string, scale?: MoneyScale, explicit?: number): number {
  if (explicit !== undefined) return explicit;
  if (scale) return 2;
  return iso === "JPY" ? 0 : 2;
}

function resolveMinimumDigits(scaled: number, digits: number, scale?: MoneyScale): number {
  if (scale) return Math.min(2, digits);
  return Number.isInteger(Number(scaled.toFixed(digits))) ? 0 : digits;
}

export function targetPriceDecimals(value: number): number {
  const magnitude = Math.abs(value);
  if (magnitude >= 100) return 0;
  return magnitude >= 10 ? 1 : 2;
}

export function formatTargetPrice(
  value: number | null | undefined,
  currency: string | null | undefined = "USD",
): string {
  return formatMoney(value, currency, { maximumFractionDigits: targetPriceDecimals(value ?? 0) });
}

export function formatQuotePrice(
  value: number | null | undefined,
  currency: string | null | undefined = "USD",
): string {
  return formatMoney(value, currency, { fixed: true });
}

export function formatMoney(
  value: number | null | undefined,
  currency: string | null | undefined = "USD",
  options?: {
    scale?: MoneyScale;
    maximumFractionDigits?: number;
    compact?: boolean;
    fixed?: boolean;
  },
): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return "—";
  const iso = (currency ?? "USD").trim().toUpperCase();
  const { scaled, suffix } = resolveMoneyScale(value, options?.scale);
  const digits = resolveFractionDigits(iso, options?.scale, options?.maximumFractionDigits);
  const compact = !options?.scale && options?.compact;
  const minimumFractionDigits = compact
    ? 0
    : options?.fixed
      ? digits
      : resolveMinimumDigits(scaled, digits, options?.scale);
  const magnitude = Math.abs(scaled).toLocaleString("en-US", {
    notation: compact ? "compact" : "standard",
    maximumFractionDigits: digits,
    minimumFractionDigits,
  });
  const negative = scaled < 0 && Number(scaled.toFixed(digits)) !== 0;
  return `${negative ? "-" : ""}${currencyPrefix(iso)}${magnitude}${suffix}`;
}

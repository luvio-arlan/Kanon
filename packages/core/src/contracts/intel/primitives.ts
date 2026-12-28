import { z } from "zod";

export const IsoDateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "日期必须为 YYYY-MM-DD 格式。");
export type IsoDate = z.infer<typeof IsoDateSchema>;

export const CurrencyCodeSchema = z.enum(["USD", "HKD", "CNY", "EUR", "GBP", "JPY"]);
export type CurrencyCode = z.infer<typeof CurrencyCodeSchema>;

export const FxSourceSchema = z.enum(["identity", "ecb_reference", "broker"]);
export type FxSource = z.infer<typeof FxSourceSchema>;

export const DataLicenseClassSchema = z.enum(["licensed", "public_reference", "unofficial"]);
export type DataLicenseClass = z.infer<typeof DataLicenseClassSchema>;

const SUFFIX_CURRENCY_MAP: ReadonlyArray<[RegExp, CurrencyCode | null]> = [
  [/^\d{1,5}[.-]HK$/i, "HKD"],
  [/\.HK$/i, "HKD"],
  [/^\d{6}[.-](SS|SZ)$/i, "CNY"],
  [/\.(SS|SZ)$/i, "CNY"],
  [/^\d{4}[.-]T$/i, "JPY"],
  [/\.T$/i, "JPY"],
  [/\.L$/i, "GBP"],
  [/\.(PA|DE|AS)$/i, "EUR"],
  [/\.(TW|KS|AX|SW|TO)$/i, null],
];

export function inferCurrencyFromTicker(ticker: string): CurrencyCode | null {
  const upper = ticker.trim().toUpperCase();
  for (const [re, cur] of SUFFIX_CURRENCY_MAP) {
    if (re.test(upper)) return cur;
  }
  return "USD";
}

const UNSUPPORTED_REPORTING_CURRENCY: ReadonlyArray<readonly [RegExp, string]> = [
  [/\.TWO?$/i, "TWD"],
  [/\.K[SQ]$/i, "KRW"],
  [/\.AX$/i, "AUD"],
  [/\.SW$/i, "CHF"],
  [/\.TO$/i, "CAD"],
];

export function resolveThesisCurrency(params: {
  ticker: string;
  liveQuoteCurrency?: string | null;
  secReportingCurrency?: string | null;
}): string {
  const live = params.liveQuoteCurrency?.trim().toUpperCase();
  if (live && /^[A-Z]{3}$/.test(live)) return live;
  const inferred = inferCurrencyFromTicker(params.ticker);
  if (inferred) return inferred;
  const sec = params.secReportingCurrency?.trim().toUpperCase();
  if (sec && /^[A-Z]{3}$/.test(sec)) return sec;
  const ticker = params.ticker.trim();
  return UNSUPPORTED_REPORTING_CURRENCY.find(([re]) => re.test(ticker))?.[1] ?? "USD";
}

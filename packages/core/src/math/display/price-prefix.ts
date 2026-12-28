import { resolveThesisCurrency } from "../../contracts/intel/primitives";

const CURRENCY_PREFIX: Readonly<Record<string, string>> = {
  USD: "$",
  HKD: "HK$",
  CNY: "¥",
  EUR: "€",
  GBP: "£",
  TWD: "NT$",
  CAD: "CA$",
  AUD: "AU$",
};

export function isoPricePrefix(currency: string): string {
  return CURRENCY_PREFIX[currency] ?? `${currency} `;
}

export function tickerPricePrefix(ticker: string): string {
  return isoPricePrefix(resolveThesisCurrency({ ticker }));
}

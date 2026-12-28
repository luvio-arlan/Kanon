import { COMPANY_LOGO_INDEX } from "./company-logo-index";

const LOGO_BY_TICKER: ReadonlyMap<string, string> = new Map(
  COMPANY_LOGO_INDEX.trim()
    .split(/\s+/)
    .map((pair) => pair.split("=") as [string, string]),
);

export function resolveCompanyLogoPath(ticker: string): string | null {
  const file = LOGO_BY_TICKER.get(ticker.trim().toUpperCase());
  return file ? `/logos/${file}.svg` : null;
}

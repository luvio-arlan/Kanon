import { resolveCompanyLogoPath } from "@kanon/core";
import { CompanyLogo } from "@kanon/ui";

export function CompanyMark(p: { ticker: string; size?: number; className?: string }) {
  return (
    <CompanyLogo
      ticker={p.ticker}
      src={resolveCompanyLogoPath(p.ticker)}
      size={p.size}
      className={p.className}
    />
  );
}

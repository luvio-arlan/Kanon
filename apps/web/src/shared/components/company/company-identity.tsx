import { cn, SharedElement } from "@kanon/ui";
import type { ReactNode } from "react";
import { CompanyMark } from "./company-mark";

export function CompanyIdentityMark(p: {
  thesisId: string;
  ticker: string;
  size: number;
  className?: string;
}) {
  return (
    <SharedElement name={`company-mark-${p.thesisId}`}>
      <span className={cn("inline-flex shrink-0", p.className)}>
        <CompanyMark ticker={p.ticker} size={p.size} />
      </span>
    </SharedElement>
  );
}

export function CompanyIdentityName(p: {
  thesisId: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <SharedElement name={`company-name-${p.thesisId}`}>
      <span className={p.className}>{p.children}</span>
    </SharedElement>
  );
}

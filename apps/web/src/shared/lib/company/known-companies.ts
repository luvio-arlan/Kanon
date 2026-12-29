"use client";

import { shortCompanyName } from "@kanon/core";
import { useEffect } from "react";

export interface KnownCompany {
  id: string;
  ticker: string;
  companyName: string;
}

const known = new Map<string, KnownCompany>();

export function useRememberCompanies(companies: readonly KnownCompany[]): void {
  useEffect(() => {
    for (const { id, ticker, companyName } of companies)
      known.set(id, { id, ticker, companyName: shortCompanyName(companyName) });
  }, [companies]);
}

export function recallCompany(id: string | undefined): KnownCompany | null {
  return (id && known.get(id)) || null;
}

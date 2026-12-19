"use client";

import type { CurrencyCode } from "@kanon/core";
import { Sheet } from "@kanon/ui";
import { createContext, type ReactNode, useContext, useState } from "react";
import type { TxDraft } from "./ledger-tx-draft";

export const LedgerDrafts = createContext<Map<string, TxDraft> | null>(null);

function useInitialCash() {
  const [cashText, setCashText] = useState("0");
  const [baseCurrency, setBaseCurrency] = useState<CurrencyCode>("USD");
  return { cashText, setCashText, baseCurrency, setBaseCurrency };
}
const InitialCashDraft = createContext<ReturnType<typeof useInitialCash> | null>(null);

export function useInitialCashDraft() {
  const initial = useContext(InitialCashDraft);
  if (!initial) throw new Error("Missing ledger draft provider");
  return initial;
}

export function LedgerSheet({
  children,
  open,
  onClose,
}: {
  children: ReactNode;
  open: boolean;
  onClose: () => void;
}) {
  const [transactions] = useState(() => new Map<string, TxDraft>());
  const initial = useInitialCash();
  return (
    <InitialCashDraft value={initial}>
      <LedgerDrafts value={transactions}>
        <Sheet open={open} onOpenChange={(v) => !v && onClose()} title="账本" size="md">
          {children}
        </Sheet>
      </LedgerDrafts>
    </InitialCashDraft>
  );
}

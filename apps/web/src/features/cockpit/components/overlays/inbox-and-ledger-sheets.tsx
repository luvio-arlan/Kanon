"use client";

import type { LedgerPrefill } from "@kanon/core";
import { useMemo, useState } from "react";
import { ResearchInboxSheet } from "./inbox-sheet";
import { PortfolioLedgerSheet } from "./ledger/portfolio-ledger-sheet";
import type { LedgerThesisRef } from "./ledger/tx-draft";

export function CockpitWorkflowSheets(p: {
  inboxOpen: boolean;
  ledgerOpen: boolean;
  theses: readonly LedgerThesisRef[];
  onCloseInbox: () => void;
  onCloseLedger: () => void;
}) {
  const [prefill, setPrefill] = useState<LedgerPrefill | null>(null);
  const tickerByThesisId = useMemo(
    () => new Map(p.theses.map((t) => [t.id, t.ticker])),
    [p.theses],
  );
  return (
    <>
      <ResearchInboxSheet
        open={p.inboxOpen}
        tickerByThesisId={tickerByThesisId}
        onClose={p.onCloseInbox}
        onExecuted={(next) => {
          p.onCloseInbox();
          setPrefill(next);
        }}
      />
      <PortfolioLedgerSheet
        open={p.ledgerOpen || prefill !== null}
        theses={p.theses}
        prefill={prefill}
        onClose={() => {
          setPrefill(null);
          p.onCloseLedger();
        }}
      />
    </>
  );
}

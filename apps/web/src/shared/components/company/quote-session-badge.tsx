import { inferCurrencyFromTicker, type MarketSessionState, usEquitySession } from "@kanon/core";
import { MarketSessionBadge } from "@kanon/ui";

function sessionNote(ticker: string): string | null {
  if (inferCurrencyFromTicker(ticker) !== "USD") return null;
  const day = usEquitySession(new Date());
  return day.kind === "half" ? "半日市" : day.holiday;
}

export function QuoteSessionBadge({
  ticker,
  session,
}: {
  ticker: string;
  session: MarketSessionState;
}) {
  return <MarketSessionBadge session={session} note={sessionNote(ticker)} compact />;
}

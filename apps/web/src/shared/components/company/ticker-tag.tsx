import { cn } from "@kanon/ui";
import { CompanyMark } from "./company-mark";

export function TickerTag(p: { ticker: string; name?: string; size?: number; className?: string }) {
  return (
    <span className={cn("inline-flex min-w-0 items-center gap-2 whitespace-nowrap", p.className)}>
      <CompanyMark ticker={p.ticker} size={p.size ?? 22} />
      <span className="font-mono font-semibold text-ink-primary">{p.ticker}</span>
      {p.name ? <span className="truncate font-sans text-ink-muted">{p.name}</span> : null}
    </span>
  );
}

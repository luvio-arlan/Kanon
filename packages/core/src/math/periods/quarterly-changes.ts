import type { SecQuarterlyFinancial } from "../../schemas/v4-extensions";
import { financialDelta } from "./comparison";
import { parseFinancialPeriod, previousFinancialPeriod } from "./financial-periods";

type QuarterlyChange = {
  row: SecQuarterlyFinancial;
  basis: "paired" | "snapshot" | "unavailable";
};

function unavailable(q: SecQuarterlyFinancial): QuarterlyChange {
  return { basis: "unavailable", row: { ...q, revenueYoYPct: null, grossMarginYoYBps: null } };
}

function snapshot(row: SecQuarterlyFinancial): QuarterlyChange {
  if (row.revenueYoYPct === null && row.grossMarginYoYBps === null) return unavailable(row);
  return { basis: "snapshot", row };
}

export function quarterlyChanges(quarters: readonly SecQuarterlyFinancial[]): QuarterlyChange[] {
  const byLabel = new Map<string, SecQuarterlyFinancial | null>();
  for (const row of quarters) {
    const p = parseFinancialPeriod(row.periodLabel);
    if (p?.q) byLabel.set(p.label, byLabel.has(p.label) ? null : row);
  }
  return quarters.map((row) => {
    const p = parseFinancialPeriod(row.periodLabel);
    if (!p?.q || !byLabel.get(p.label)) return unavailable(row);
    const previous = previousFinancialPeriod(p.label, "year");
    const start = previous ? byLabel.get(previous) : undefined;
    if (start === undefined) return snapshot(row);
    if (!start || start.endDate >= row.endDate) return unavailable(row);
    return {
      basis: "paired",
      row: {
        ...row,
        revenueYoYPct: financialDelta("revenue", start.revenue, row.revenue),
        grossMarginYoYBps: financialDelta(
          "grossMarginPct",
          start.grossMarginPct,
          row.grossMarginPct,
        ),
      },
    };
  });
}

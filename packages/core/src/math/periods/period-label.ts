export function parseFinancialPeriod(input: string) {
  const label = input
    .trim()
    .toUpperCase()
    .replace(/^(Q[1-4])\s*((?:CY|FY)?\d{2,4})$/, "$2 $1");
  const match = /^(FY|CY)?(\d{4}|\d{2})(?:\s*Q([1-4]))?$/.exec(label);
  if (!match) return null;
  const year = Number(match[2]) + (match[2]?.length === 2 ? 2000 : 0);
  const q = Number(match[3] ?? 0);
  const basis = match[1] ?? (q ? "CY" : "FY");
  if (!q && basis === "CY") return null;
  return { label: q ? `${basis}${year} Q${q}` : `FY${year}`, basis, year, q, index: year * 4 + q };
}

export function previousFinancialPeriod(label: string, mode: "year" | "quarter") {
  const p = parseFinancialPeriod(label);
  if (!p || (!p.q && mode === "quarter")) return null;
  if (!p.q) return `FY${p.year - 1}`;
  const index = p.index - (mode === "year" ? 4 : 1) - 1;
  return `${p.basis}${Math.floor(index / 4)} Q${(index % 4) + 1}`;
}

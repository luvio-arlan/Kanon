import { relativeChangePct } from "@kanon/core";
import { extractNormalizedNumbers, matchesFigure } from "./claim-verifier";

const ANNUAL_COMPARISON =
  /\b(diluted (?:eps|earnings per share)|(?:total |net )?revenue|net income|operating income|free cash flow) (?:rose|grew|increased|declined|decreased|fell|changed) from \$(\d+(?:\.\d+)?)\s*(million|billion)?(?: split-adjusted)?\s+in (?:fiscal(?: year)? |FY)(\d{4}) to \$(\d+(?:\.\d+)?)\s*(million|billion)?\s+in (?:fiscal(?: year)? |FY)(\d{4})(?=[.,; ]|$)/i;

const REQUESTED_METRICS = [
  /稀释.*每股收益|每股收益|eps|earnings per share/i,
  /营收|收入|revenue/i,
  /净利润|net income/i,
  /营业利润|operating income/i,
  /自由现金流|free cash flow|fcf/i,
];

export function annualComparison(text: string, question?: string) {
  const match = text.match(ANNUAL_COMPARISON);
  if (
    !match ||
    match[3]?.toLowerCase() !== match[6]?.toLowerCase() ||
    Number(match[7]) <= Number(match[4]) ||
    Number(match[2]) <= 0
  )
    return null;
  if (question && !REQUESTED_METRICS.some((re) => re.test(match[1] ?? "") && re.test(question)))
    return null;
  const change = relativeChangePct(Number(match[2]), Number(match[5]));
  if (change === null || !Number.isFinite(change)) return null;
  return `工具测算（非原文披露） FY${match[4]} → FY${match[7]} ${match[1]} 区间变化 ${change}%。`;
}

const MAGNITUDE_RE =
  /万亿|十亿|千万|百万|十万|亿|万|trillion|billion|million|bn|mn|\d\s*[TBMK]\)?$/i;

export function hasUnsupportedAmount(answer: string, sources: string[]) {
  const pool = sources.flatMap((s) => extractNormalizedNumbers(s, true));
  return extractNormalizedNumbers(answer).some(
    (n) =>
      n.kind === "scalar" &&
      n.unit !== "multiple" &&
      (n.unit || MAGNITUDE_RE.test(n.raw)) &&
      !pool.some((c) => matchesFigure(n, c)),
  );
}

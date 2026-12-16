export interface PeriodTag {
  fy: number | null;
  fp: "FY" | "Q1" | "Q2" | "Q3" | "Q4" | null;
}

const CN_QUARTER: Record<string, "Q1" | "Q2" | "Q3" | "Q4"> = {
  "1": "Q1",
  "2": "Q2",
  "3": "Q3",
  "4": "Q4",
  一: "Q1",
  二: "Q2",
  三: "Q3",
  四: "Q4",
  first: "Q1",
  second: "Q2",
  third: "Q3",
  fourth: "Q4",
};

const TRAILING_PERIOD_RE =
  /^\D{0,4}\d[\d.,]*[^\d,，;；。]{0,24}?\b(?:in|for|during)\s+([^,，;；。]{0,48})/i;

function parseYearFromSlice(slice: string): number | null {
  const explicitMatch = [
    ...slice.matchAll(/\b(?:FY|fiscal(?:\s+year)?)\s*(\d{2,4})\b|(\d{4})\s*财年/gi),
  ].at(-1);
  const rawExplicit = explicitMatch?.[1] ?? explicitMatch?.[2];
  if (rawExplicit) {
    const yr = Number(rawExplicit);
    return yr < 100 ? 2000 + yr : yr;
  }
  const plainMatch = [
    ...slice.matchAll(
      /\bQ[1-4]\s*['’]?(20\d{2})\b|(20\d{2})\s*年|\b(?:in|for|during)\s+(20\d{2})\b|\b(?:ended|ending)\s+[a-z]+\s+\d{1,2},?\s+(20\d{2})\b/gi,
    ),
  ].at(-1);
  const rawPlain = plainMatch?.[1] ?? plainMatch?.[2] ?? plainMatch?.[3] ?? plainMatch?.[4];
  return rawPlain ? Number(rawPlain) : null;
}

function parseQuarterFromSlice(slice: string, fy: number | null): PeriodTag["fp"] {
  const qMatch = [
    ...slice.matchAll(
      /\b(Q[1-4])\b|第([1-4一二三四])季度|\b(first|second|third|fourth)\s+quarter\b/gi,
    ),
  ].at(-1);
  if (qMatch?.[1]) return qMatch[1].toUpperCase() as "Q1" | "Q2" | "Q3" | "Q4";
  const word = qMatch?.[2] ?? qMatch?.[3]?.toLowerCase();
  if (word) return CN_QUARTER[word] ?? null;
  return fy !== null ? "FY" : null;
}

export function parseNearbyPeriod(text: string, index: number): PeriodTag | null {
  const boundary = /[。！？；;\n]|\.\s+/;
  const before =
    text
      .slice(Math.max(0, index - 80), index)
      .split(boundary)
      .at(-1) ?? "";
  const after = text.slice(index, index + 80).split(boundary)[0] ?? "";
  const trailing =
    TRAILING_PERIOD_RE.exec(after)?.[1]?.split(/\b(?:to|from|and|versus|vs|compared)\b/i)[0] ?? "";
  const slice =
    parseYearFromSlice(trailing) !== null
      ? trailing
      : parseYearFromSlice(before) === null
        ? before + (after.split(/[,，](?!\d{3}\b)/)[0] ?? "")
        : before;
  const fy = parseYearFromSlice(slice);
  const fp = parseQuarterFromSlice(slice, fy);
  return fy === null && fp === null ? null : { fy, fp };
}

export function periodsCompatible(
  claimPeriod: PeriodTag | null,
  evidencePeriod: PeriodTag | null,
): boolean {
  if (!claimPeriod) return true;
  if (!evidencePeriod) return false;
  return (
    (claimPeriod.fy === null || claimPeriod.fy === evidencePeriod.fy) &&
    (claimPeriod.fp === null || claimPeriod.fp === evidencePeriod.fp)
  );
}

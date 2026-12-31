export interface PeriodTag {
  basis?: "FY" | "CY";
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
    ...slice.matchAll(/\b(?:FY|CY|fiscal(?:\s+year)?)\s*(\d{2,4})\b|(\d{4})\s*财年/gi),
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

const RANGE_PREFIX =
  /\b((?:FY|CY)\d{2,4}(?:\s+Q[1-4])?)\s*[（(]?\s*[）)]?\s*(?:→|至|到|–|\bto\b)\s*((?:FY|CY)\d{2,4}(?:\s+Q[1-4])?)/gi;
const FIRST_ENDPOINT =
  /^[^\d]{0,4}\d[\d.,]*\s*(?:%|亿|万|billion|million)?\s*(?:USD|美元)?\s*(?:→|增至|降至|升至|变为|至|到|\bto\b)/i;
const SHARE_PERIOD =
  /^[^\d]{0,4}\d[\d.,]*[^,;。]{0,15}\bout of\b[^,;。]{0,65}?\bin\s+(fiscal(?: year)?\s+\d{4})/i;

function periodTag(slice: string): PeriodTag | null {
  const fy = parseYearFromSlice(slice);
  const fp = parseQuarterFromSlice(slice, fy);
  const cue = [...slice.matchAll(/\b(CY|FY|fiscal)\s*\d{2,4}\b|\d{4}\s*财年/gi)].at(-1);
  const basis = cue ? (cue[1]?.toUpperCase() === "CY" ? "CY" : "FY") : undefined;
  return fy === null && fp === null ? null : { fy, fp, basis };
}

export function parseNearbyPeriod(text: string, index: number): PeriodTag | null {
  const boundary = /[。！？；;\n]|\.\s+/;
  const before =
    text
      .slice(Math.max(0, index - 240), index)
      .split(boundary)
      .at(-1) ?? "";
  const after = text.slice(index, index + 115).split(boundary)[0] ?? "";
  const range = [...before.matchAll(RANGE_PREFIX)].at(-1);
  if (range && !/(?:FY|CY)\s*\d|\bQ[1-4]\b/i.test(before.slice(range.index + range[0].length))) {
    return periodTag(range[FIRST_ENDPOINT.test(after) ? 1 : 2] ?? "");
  }
  const shared = SHARE_PERIOD.exec(after)?.[1];
  if (shared && parseYearFromSlice(before) === null) return periodTag(shared);
  return localPeriod(before, after);
}

function localPeriod(before: string, after: string) {
  const trailing =
    TRAILING_PERIOD_RE.exec(after)?.[1]?.split(/\b(?:to|from|and|versus|vs|compared)\b/i)[0] ?? "";
  const slice =
    parseYearFromSlice(trailing) !== null
      ? trailing
      : parseYearFromSlice(before) === null
        ? before + (after.split(/[,，](?!\d{3}\b)/)[0] ?? "")
        : before;
  return periodTag(slice);
}

export function periodsCompatible(
  claimPeriod: PeriodTag | null,
  evidencePeriod: PeriodTag | null,
): boolean {
  if (!claimPeriod) return true;
  if (!evidencePeriod) return false;
  return (
    (!claimPeriod.basis || !evidencePeriod.basis || claimPeriod.basis === evidencePeriod.basis) &&
    (claimPeriod.fy === null || claimPeriod.fy === evidencePeriod.fy) &&
    (claimPeriod.fp === null || claimPeriod.fp === evidencePeriod.fp)
  );
}

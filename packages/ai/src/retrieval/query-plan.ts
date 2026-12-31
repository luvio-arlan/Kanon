import { expandLexiconTerms } from "./fin-lexicon";

export interface PlannedPeriodRef {
  fiscalYear: number | null;
  fiscalPeriod: "FY" | "Q1" | "Q2" | "Q3" | "Q4" | null;
}

export interface BilingualQueryPlan {
  englishTerms: string[];
  concepts: string[];
  periods: PlannedPeriodRef[];
  tsQuery: string;
}

const STOP_EN = new Set([
  "what",
  "was",
  "were",
  "the",
  "for",
  "and",
  "from",
  "with",
  "does",
  "did",
  "how",
  "why",
  "who",
  "when",
  "are",
  "this",
  "that",
]);

const CN_Q: Record<string, "Q1" | "Q2" | "Q3" | "Q4"> = {
  "1": "Q1",
  "2": "Q2",
  "3": "Q3",
  "4": "Q4",
  一: "Q1",
  二: "Q2",
  三: "Q3",
  四: "Q4",
};

const PERIOD_PATTERN =
  /\bQ([1-4])\s*(?:[FC]Y|fiscal(?:\s+year)?)?\s*['’]?(\d{2}|\d{4})\b|(?:\b[FC]Y\s*['’]?(\d{2}|\d{4})|\b(20\d{2}))(?!\d)\s*(?:财年|年)?\s*(?:Q([1-4])|第?([1-4一二三四])季度)?/gi;

function isAmount(question: string, match: RegExpExecArray) {
  if (!match[4] || /[年Q季度]/i.test(match[0])) return false;
  const before = question.slice(0, match.index);
  const after = question.slice(match.index + match[0].length);
  return (
    /[$¥￥€£]\s*$/.test(before) ||
    /^(?:[亿万千元股%％]|[.,]\d|(?:billion|million|bn|mn|usd|cny)\b)/i.test(after)
  );
}

function periodBasis(text: string) {
  if (/CY/i.test(text)) return "CY";
  if (/FY|财年|fiscal/i.test(text)) return "FY";
  return null;
}

export function extractPeriodMentions(question: string) {
  const periods = new Map<
    string,
    {
      fiscalYear: number;
      fiscalPeriod: PlannedPeriodRef["fiscalPeriod"];
      basis: "FY" | "CY" | null;
    }
  >();
  for (const match of question.matchAll(PERIOD_PATTERN)) {
    if (isAmount(question, match)) continue;
    const year = Number(match[2] ?? match[3] ?? match[4]);
    const fiscalYear = year < 100 ? 2000 + year : year;
    const quarter = match[1] ?? match[5] ?? match[6];
    const fiscalPeriod = quarter ? (CN_Q[quarter] ?? null) : "FY";
    const basis = periodBasis(match[0]);
    periods.set(`${basis}:${fiscalYear}:${fiscalPeriod}`, { fiscalYear, fiscalPeriod, basis });
  }
  return [...periods.values()];
}

function sanitizeTsTerm(term: string): string {
  const trimmed = term.trim();
  if (trimmed.startsWith('"') && trimmed.endsWith('"')) {
    const inner = trimmed
      .slice(1, -1)
      .replace(/[^a-z0-9\s-]/gi, "")
      .trim();
    return inner ? `"${inner}"` : "";
  }
  return trimmed.replace(/[^a-z0-9-]/gi, "").trim();
}

export function planBilingualQuery(question: string): BilingualQueryPlan {
  const { englishTerms, concepts } = expandLexiconTerms(question);
  const periods = extractPeriodMentions(question).map(({ fiscalYear, fiscalPeriod }) => ({
    fiscalYear,
    fiscalPeriod,
  }));
  const cleaned = englishTerms
    .map(sanitizeTsTerm)
    .filter((t) => {
      const bare = t.replaceAll('"', "");
      return bare.length >= 2 && !STOP_EN.has(bare.toLowerCase());
    })
    .slice(0, 14);
  return {
    englishTerms: cleaned.map((t) => t.replaceAll('"', "")),
    concepts,
    periods,
    tsQuery: cleaned.join(" OR "),
  };
}

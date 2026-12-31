export interface ParsedNumericToken {
  raw: string;
  value: number;
  kind: "pct" | "scalar";
  index: number;
  unit?: string;
  basis?: string;
}

const SEC_FORM_TOKEN_RE =
  /\b(?:10-K\/A|10-Q\/A|20-F\/A|10-K|10-Q|8-K|20-F|6-K|NT\s*10-K|DEF\s*14A|S-1|(?:Form\s+)?13[FHG](?:-HR)?|Form\s+4|Item\s+\d+(?:\.\d+)?)\b/gi;

const PCT_UNITS = new Set([
  "%",
  "％",
  "pct",
  "pp",
  "percentage point",
  "percentage points",
  "百分点",
  "个百分点",
]);
const BPS_UNITS = new Set(["bps", "基点", "个基点"]);

const UNIT_MULTIPLIER: Record<string, number> = {
  t: 1e12,
  trillion: 1e12,
  万亿: 1e12,
  b: 1e9,
  bn: 1e9,
  billion: 1e9,
  十亿: 1e9,
  亿: 1e8,
  千万: 1e7,
  m: 1e6,
  mn: 1e6,
  million: 1e6,
  百万: 1e6,
  十万: 1e5,
  万: 1e4,
  k: 1e3,
};

const NUM_WITH_UNIT_RE =
  /(?<![a-zA-Z0-9])(?:(?:(?:HK|US|NT|CA|AU)?\$|€|£|¥)(?=\())?(?:(\()\s*)?(?:([-−])\s*)?(?:(?:(?:HK|US|NT|CA|AU)?\$|€|£|¥|USD|EUR|GBP|CNY|RMB|JPY|TWD|HKD)\s*)?([-−]?\d+(?:,\d{3})*(?:\.\d+)?)\s*(\))?\s*([%％]|pct|percentage\s+points?|pp\b|个百分点|百分点|个基点|基点|bps|trillion|billion|million|bn|mn|万亿|十亿|千万|百万|十万|亿|万|倍|×|[XTBMK](?![a-zA-Z]))?\s*(\))?/gi;

export const ISO_DATE = /(?<![\d$])(?:19|20)\d\d-(?:0[1-9]|1[0-2])-(?:0[1-9]|[12]\d|3[01])(?!\d)/g;

export function sanitizeFormTokens(text: string): string {
  return text
    .replace(ISO_DATE, (m) => " ".repeat(m.length))
    .replace(SEC_FORM_TOKEN_RE, (m) => " ".repeat(m.length));
}

function classifyUnitValue(
  base: number,
  unitRaw: string,
): { value: number; kind: "pct" | "scalar" } {
  if (PCT_UNITS.has(unitRaw)) return { value: base, kind: "pct" };
  if (BPS_UNITS.has(unitRaw)) return { value: base / 100, kind: "pct" };
  return { value: base * (UNIT_MULTIPLIER[unitRaw] ?? 1), kind: "scalar" };
}

const CURRENCIES: Record<string, string> = {
  $: "USD",
  US$: "USD",
  DOLLAR: "USD",
  DOLLARS: "USD",
  美元: "USD",
  "€": "EUR",
  欧元: "EUR",
  "£": "GBP",
  英镑: "GBP",
  HK$: "HKD",
  港元: "HKD",
  港币: "HKD",
  NT$: "TWD",
  新台币: "TWD",
  CA$: "CAD",
  AU$: "AUD",
  "¥": "CNY",
  人民币: "CNY",
  RMB: "CNY",
  日元: "JPY",
  元: "CNY",
};

function financialUnit(m: RegExpExecArray, unit: string) {
  if (["%", "％", "pct"].includes(unit)) return "percent";
  if (PCT_UNITS.has(unit) || BPS_UNITS.has(unit)) return "points";
  if (["x", "倍", "×"].includes(unit)) return "multiple";
  const suffix = m.input.slice(m.index + m[0].length, m.index + m[0].length + 10);
  if (!unit && /^\s*(?:天|days?\b)/i.test(suffix)) return "days";
  if (!unit && /^\s*(?:年(?!度)|(?:years?|yrs?|y)\b)/i.test(suffix) && Number(m[3]) < 100)
    return "years";
  const currency = (
    m[0].match(/(?:HK|US|NT|CA|AU)?\$|€|£|¥|USD|EUR|GBP|CNY|RMB|JPY|TWD|HKD/i)?.[0] ??
    suffix.match(
      /^\s*(?:美元|欧元|英镑|港元|港币|新台币|人民币|日元|元|USD|EUR|GBP|CNY|RMB|JPY|TWD|HKD|dollars?\b)/i,
    )?.[0]
  )
    ?.trim()
    .toUpperCase();
  return currency ? (CURRENCIES[currency] ?? currency) : undefined;
}

function accountingBasis(m: RegExpExecArray) {
  const clause = m.input
    .slice(Math.max(0, m.index - 48), m.index)
    .replace(/(?:stock[- ]+)?split[- ]adjusted|经调整拆股|经调整分股/gi, "")
    .split(/[。；;，、\n]|,(?!\d{3}\b)|\.\s/)
    .at(-1);
  const cue = [...(clause ?? "").matchAll(/(?:non[- ]?|非)?GAAP|IFRS|adjusted|经调整/gi)].at(
    -1,
  )?.[0];
  if (!cue) return undefined;
  return /^(?:GAAP|IFRS)$/i.test(cue) ? cue.toUpperCase() : "adjusted";
}

const AMOUNT_TAIL_RE =
  /\d\s*(?:[%％]|万亿|十亿|千万|百万|亿|万|trillion|billion|million|bn|mn|[BMK])?\s*(?:美元|欧元|英镑|港元|港币|新台币|人民币|日元|元|USD|EUR|GBP|CNY|RMB|JPY|TWD|HKD)?\s*$/i;

function isTranslationGloss(m: RegExpExecArray): boolean {
  return Boolean(m[1]) && AMOUNT_TAIL_RE.test(m.input.slice(Math.max(0, m.index - 24), m.index));
}

function parseNumericMatch(m: RegExpExecArray): ParsedNumericToken | null {
  const isNeg = Boolean((m[1] && (m[4] || m[6]) && !isTranslationGloss(m)) || m[2]);
  const rawNum = (m[3] ?? "").replaceAll(",", "").replace("−", "-");
  const parsed = Number(rawNum);
  const base = isNeg && parsed > 0 ? -parsed : parsed;
  const unitRaw = (m[5] ?? "").trim().replace(/\s+/g, " ").toLowerCase();
  const unit = financialUnit(m, unitRaw);
  const isBareYear =
    !unit && !unitRaw && /^\d{4}$/.test(rawNum) && parsed >= 1990 && parsed <= 2040;
  if (!Number.isFinite(base) || isBareYear) return null;
  const { value, kind } = classifyUnitValue(base, unitRaw);
  return {
    raw: m[0].trim(),
    value,
    kind,
    index: m.index,
    unit,
    basis: accountingBasis(m),
  };
}

export function extractCnAndEnNumbers(text: string): ParsedNumericToken[] {
  const sanitized = sanitizeFormTokens(text);
  const out: ParsedNumericToken[] = [];
  for (const m of sanitized.matchAll(NUM_WITH_UNIT_RE)) {
    const tok = parseNumericMatch(m);
    if (tok) out.push(tok);
  }
  return out;
}

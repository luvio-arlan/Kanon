import { z } from "zod";

const tolerant = <T extends z.ZodType>(schema: T) => schema.optional().catch(undefined);
const tolerantStrings = () => tolerant(z.array(z.string().catch("")));

export const SecIssuerIdSchema = z
  .union([z.number().int().positive(), z.string()])
  .transform(String)
  .pipe(z.string().regex(/^(?!0+$)\d{1,10}$/))
  .transform((n) => n.padStart(10, "0"));

export const SecTickerTableSchema = z.record(
  z.string(),
  z.object({
    ticker: z.string().optional(),
    cik_str: tolerant(SecIssuerIdSchema),
  }),
);
export const SecSubmissionsSchema = z.object({
  cik: SecIssuerIdSchema.optional(),
  name: tolerant(z.string()),
  filings: tolerant(
    z.object({
      recent: tolerant(
        z.object({
          form: tolerantStrings(),
          filingDate: tolerantStrings(),
          reportDate: tolerantStrings(),
          accessionNumber: tolerantStrings(),
          primaryDocument: tolerantStrings(),
          primaryDocDescription: tolerantStrings(),
          items: tolerant(z.array(z.union([z.string(), z.array(z.string())]).catch(""))),
        }),
      ),
    }),
  ),
});
export type SecSubmissionsResponse = z.infer<typeof SecSubmissionsSchema>;

const SecFactUnitSchema = z.object({
  accn: tolerant(z.string()),
  val: tolerant(z.number()),
  form: tolerant(z.string()),
  fy: tolerant(z.number()),
  fp: tolerant(z.string()),
  start: tolerant(z.string()),
  end: tolerant(z.string()),
  filed: tolerant(z.string()),
  frame: tolerant(z.string()),
});
const SecNamespaceSchema = z.record(
  z.string(),
  z.object({ units: z.record(z.string(), z.array(SecFactUnitSchema).optional()).optional() }),
);
export const SecCompanyFactsSchema = z.object({
  cik: SecIssuerIdSchema.optional(),
  facts: z.object({
    "us-gaap": SecNamespaceSchema.optional(),
    "ifrs-full": SecNamespaceSchema.optional(),
    dei: SecNamespaceSchema.optional(),
  }),
});

export interface SecFactUnit {
  accn?: string;
  val?: number;
  form?: string;
  fy?: number;
  fp?: string;
  start?: string;
  end?: string;
  filed?: string;
  frame?: string;
}

export const QUARTER_FRAME_RE = /^CY(\d{4})Q([1-4])$/;
const ANNUAL_FORMS = new Set(["10-K", "10-K/A", "20-F", "20-F/A", "40-F", "40-F/A"]);
export const PERIODIC_FORMS = new Set([...ANNUAL_FORMS, "10-Q", "10-Q/A"]);
export const VALID_Q_FORMS = new Set([...PERIODIC_FORMS, "6-K", "6-K/A"]);

export const KNOWN_CIK_MAP: Record<string, string> = {
  MU: "0000723125",
  NVDA: "0001045810",
  TSM: "0001046179",
  AAPL: "0000320193",
  MSFT: "0000789019",
  AMZN: "0001018724",
  GOOGL: "0001652044",
  META: "0001326801",
  AVGO: "0001730168",
  AMD: "0000002488",
  ASML: "0000937966",
  TSLA: "0001318605",
  COST: "0000909832",
};

export function diffDays(start?: string, end?: string): number | null {
  if (!start || !end) return null;
  const s = Date.parse(start);
  const e = Date.parse(end);
  if (!Number.isFinite(s) || !Number.isFinite(e)) return null;
  return Math.round((e - s) / 86_400_000);
}

export function isValidAnnualRow(
  row: SecFactUnit,
  kind: "flow" | "instant",
): row is { val: number; fy: number; end?: string; filed?: string; frame?: string } {
  const annualForm = ANNUAL_FORMS.has(row.form ?? "");
  if (!annualForm || typeof row.val !== "number" || typeof row.fy !== "number") return false;
  if (kind === "instant") {
    return !row.start || (diffDays(row.start, row.end) ?? 0) <= 5;
  }
  if (row.frame && /^CY\d{4}$/.test(row.frame)) return true;
  const days = diffDays(row.start, row.end);
  if (days !== null) return days >= 320 && days <= 395;
  return !row.fp || row.fp === "FY";
}

export function resolvePeriodYear(row: { fy: number; end?: string; frame?: string }): number {
  const frameMatch = row.frame ? /^CY(\d{4})(?:Q4I)?$/.exec(row.frame) : null;
  if (frameMatch?.[1]) return Number(frameMatch[1]);
  if (row.end && /^\d{4}-\d{2}-\d{2}/.test(row.end)) {
    const yr = Number(row.end.slice(0, 4));
    const mo = Number(row.end.slice(5, 7));
    const day = Number(row.end.slice(8, 10));
    return mo === 1 || (mo === 2 && day <= 7) ? yr - 1 : yr;
  }
  return row.fy;
}

export function parseQuarterLabel(row: SecFactUnit): string | null {
  const m = row.frame ? QUARTER_FRAME_RE.exec(row.frame) : null;
  if (m?.[1] && m[2]) return `${m[1]} Q${m[2]}`;
  if (!row.end) return null;
  const month = Number(row.end.slice(5, 7));
  if (!Number.isFinite(month)) return null;
  return `${row.end.slice(0, 4)} Q${month <= 3 ? 1 : month <= 6 ? 2 : month <= 9 ? 3 : 4}`;
}

export function classifyDuration(row: SecFactUnit): "q1" | "m6" | "m9" | null {
  const days = diffDays(row.start, row.end);
  if (days === null) return null;
  if (days >= 70 && days <= 115) return "q1";
  if (days >= 160 && days <= 205) return "m6";
  return days >= 250 && days <= 295 ? "m9" : null;
}

export function shiftQuarterLabel(label: string, delta: number): string | null {
  const m = /^(\d{4})\s+Q([1-4])$/.exec(label);
  if (!m?.[1] || !m[2]) return null;
  const total = Number(m[1]) * 4 + (Number(m[2]) - 1) + delta;
  return `${Math.floor(total / 4)} Q${(((total % 4) + 4) % 4) + 1}`;
}

export function addThreeMonthsClamped(isoDate: string): string | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate);
  if (!m) return null;
  const year = Number(m[1]);
  const monthIdx = Number(m[2]) - 1 + 3;
  const targetYear = year + Math.floor(monthIdx / 12);
  const targetMonth = monthIdx % 12;
  const lastDay = new Date(Date.UTC(targetYear, targetMonth + 1, 0)).getUTCDate();
  const day = Math.min(Number(m[3]), lastDay);
  return new Date(Date.UTC(targetYear, targetMonth, day)).toISOString().slice(0, 10);
}

export function isBetterFiling(
  prev: { filed: string; endDate: string },
  next: { filed: string; endDate: string },
): boolean {
  if (next.filed && prev.filed) {
    return next.filed > prev.filed || (next.filed === prev.filed && next.endDate > prev.endDate);
  }
  return next.endDate > prev.endDate;
}

export interface QuarterPoint extends YtdBucket {
  derived?: boolean;
  periodLabel: string;
}

export interface YtdBucket {
  startDate?: string;
  endDate: string;
  val: number;
  filed: string;
}

export function upsertYtd(map: Map<string, YtdBucket>, label: string, next: YtdBucket) {
  const prev = map.get(label);
  if (!prev || isBetterFiling(prev, next)) map.set(label, next);
}

export function upsertStandalone(map: Map<string, QuarterPoint>, next: QuarterPoint) {
  const prev = map.get(next.periodLabel);
  if (!prev || isBetterFiling(prev, next)) map.set(next.periodLabel, next);
}

export function decumulateYtd(
  standalone: Map<string, QuarterPoint>,
  ytd6: Map<string, YtdBucket>,
  ytd9: Map<string, YtdBucket>,
): Map<string, QuarterPoint> {
  const out = new Map(standalone);
  for (const [current, previous] of [
    [ytd6, standalone],
    [ytd9, ytd6],
  ] as const) {
    for (const [label, cumulative] of current) {
      if (out.has(label) || !cumulative.startDate) continue;
      const prior = previous.get(shiftQuarterLabel(label, -1) ?? "");
      if (prior?.startDate !== cumulative.startDate) continue;
      out.set(label, {
        periodLabel: label,
        endDate: cumulative.endDate,
        derived: true,
        val: cumulative.val - prior.val,
        filed: cumulative.filed,
      });
    }
  }
  return out;
}

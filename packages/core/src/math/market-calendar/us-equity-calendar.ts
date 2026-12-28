export type UsTradingDayKind = "full" | "half" | "closed";

export interface UsTradingDay {
  kind: UsTradingDayKind;
  holiday: string | null;
}

const DAY_MS = 86_400_000;
const CLOSURES: ReadonlyMap<string, string> = new Map([["2025-01-09", "国家哀悼日"]]);

const iso = (ms: number) => new Date(ms).toISOString().slice(0, 10);
const utc = (year: number, month: number, day: number) => Date.UTC(year, month - 1, day);
const weekday = (ms: number) => new Date(ms).getUTCDay();

function nthWeekday(year: number, month: number, day: number, nth: number): number {
  const first = utc(year, month, 1);
  return first + (((day - weekday(first) + 7) % 7) + (nth - 1) * 7) * DAY_MS;
}

function lastMonday(year: number, month: number): number {
  const last = utc(year, month + 1, 0);
  return last - ((weekday(last) + 6) % 7) * DAY_MS;
}

function easterSunday(year: number): number {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const g = Math.floor((8 * b + 13) / 25);
  const h = (19 * a + b - d - g + 15) % 30;
  const l = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - h - (c % 4)) % 7;
  const m = Math.floor((a + 11 * h + 19 * l) / 433);
  const month = Math.floor((h + l - 7 * m + 90) / 25);
  return utc(year, month, (h + l - 7 * m + 33 * month + 19) % 32);
}

function observed(ms: number): number {
  const day = weekday(ms);
  if (day === 6) return ms - DAY_MS;
  return day === 0 ? ms + DAY_MS : ms;
}

function holidaysOf(year: number): Map<string, string> {
  const newYear = utc(year, 1, 1);
  const fixed: [number, string][] = [
    [weekday(newYear) === 6 ? Number.NaN : observed(newYear), "元旦"],
    [nthWeekday(year, 1, 1, 3), "马丁·路德·金日"],
    [nthWeekday(year, 2, 1, 3), "总统日"],
    [easterSunday(year) - 2 * DAY_MS, "耶稣受难日"],
    [lastMonday(year, 5), "阵亡将士纪念日"],
    [year >= 2022 ? observed(utc(year, 6, 19)) : Number.NaN, "六月节"],
    [observed(utc(year, 7, 4)), "独立日"],
    [nthWeekday(year, 9, 1, 1), "劳动节"],
    [nthWeekday(year, 11, 4, 4), "感恩节"],
    [observed(utc(year, 12, 25)), "圣诞节"],
  ];
  return new Map(
    fixed.flatMap(([ms, name]) => (Number.isNaN(ms) ? [] : [[iso(ms), name] as const])),
  );
}

function halfDaysOf(year: number, holidays: ReadonlyMap<string, string>): Set<string> {
  const candidates = [utc(year, 7, 3), nthWeekday(year, 11, 4, 4) + DAY_MS, utc(year, 12, 24)];
  return new Set(
    candidates
      .filter((ms) => weekday(ms) >= 1 && weekday(ms) <= 5 && !holidays.has(iso(ms)))
      .map(iso),
  );
}

export function usTradingDay(isoDate: string): UsTradingDay {
  const ms = Date.parse(`${isoDate}T00:00:00Z`);
  if (Number.isNaN(ms)) throw new Error(`Invalid ISO date: ${isoDate}`);
  const day = weekday(ms);
  if (day === 0 || day === 6) return { kind: "closed", holiday: null };
  const year = new Date(ms).getUTCFullYear();
  const holidays = holidaysOf(year);
  const holiday = holidays.get(isoDate) ?? CLOSURES.get(isoDate) ?? null;
  if (holiday) return { kind: "closed", holiday };
  return { kind: halfDaysOf(year, holidays).has(isoDate) ? "half" : "full", holiday: null };
}

const NEW_YORK = new Intl.DateTimeFormat("en-CA", {
  timeZone: "America/New_York",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

export type UsSession = "PRE" | "REGULAR" | "POST" | "CLOSED";

const OPEN = 9 * 60 + 30;
const PRE_OPEN = 4 * 60;

export function usEquitySession(at: Date): UsTradingDay & { session: UsSession } {
  const parts = Object.fromEntries(NEW_YORK.formatToParts(at).map((p) => [p.type, p.value]));
  const day = usTradingDay(`${parts.year}-${parts.month}-${parts.day}`);
  const minutes = Number(parts.hour) * 60 + Number(parts.minute);
  if (day.kind === "closed") return { ...day, session: "CLOSED" };
  const close = day.kind === "half" ? 13 * 60 : 16 * 60;
  const postClose = day.kind === "half" ? 17 * 60 : 20 * 60;
  if (minutes >= OPEN && minutes < close) return { ...day, session: "REGULAR" };
  if (minutes >= PRE_OPEN && minutes < OPEN) return { ...day, session: "PRE" };
  if (minutes >= close && minutes < postClose) return { ...day, session: "POST" };
  return { ...day, session: "CLOSED" };
}

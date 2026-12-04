import type { IntakeBasis, IntakeUnit } from "@kanon/core";
import {
  detectMetric,
  detectUnitBanners,
  type MetricMatch,
  type UnitBanner,
} from "./intake-patterns";

export { detectMetric, detectUnitBanners, type MetricMatch, type UnitBanner };

export interface TableContext {
  tableName: string;
  unitBanner: UnitBanner | null;
  conflictingBanners: boolean;
  headerPeriods: string[];
  defaultBasis: IntakeBasis;
  conflictingBasis: boolean;
}

export function detectInlineCurrencies(text: string): string[] {
  const found = new Set<string>();
  if (/(?:HK\$|HKD|港币|港元)/i.test(text)) found.add("HKD");
  if (/(?:RMB|CNY|人民币)/i.test(text)) found.add("CNY");
  if (/(?:US\$|USD|美元)/i.test(text) || (/\$(?!\s*['’]?000)/.test(text) && !/HK\$/.test(text))) {
    found.add("USD");
  }
  return [...found];
}

export function detectInlineMagnitudes(text: string): number[] {
  const found = new Set<number>();
  if (/\b(?:billions?|bn)\b|十亿/i.test(text)) found.add(1e9);
  if (/(?<!十)亿/i.test(text)) found.add(1e8);
  if (/(?<!百)万/.test(text)) found.add(1e4);
  if (/\b(?:millions?|mn)\b|百万/i.test(text)) found.add(1e6);
  if (/\b(?:thousands?|'000|’000)\b|千元/i.test(text)) found.add(1e3);
  return [...found];
}

export function detectBasis(text: string): { basis: IntakeBasis; ambiguous: boolean } {
  const hasNonIfrs = /non-?ifrs|非国际财务报告准则|经调整/i.test(text);
  const hasIfrs = /(?<!non-?)\bifrs\b|(?<!非)国际财务报告准则/i.test(text);
  const hasNonGaap = /non-?gaap|非通用会计准则/i.test(text);
  const hasGaap = /(?<!non-?)\bgaap\b|(?<!非)通用会计准则/i.test(text);
  const slash =
    /(?:ifrs\s*\/\s*non-?ifrs|non-?ifrs\s*\/\s*ifrs|gaap\s*\/\s*non-?gaap|non-?gaap\s*\/\s*gaap)/i.test(
      text,
    );
  if (slash || (hasIfrs && hasNonIfrs) || (hasGaap && hasNonGaap)) {
    return { basis: "unspecified", ambiguous: true };
  }
  if (hasNonIfrs) return { basis: "non_ifrs", ambiguous: false };
  if (hasIfrs) return { basis: "ifrs", ambiguous: false };
  if (hasNonGaap) return { basis: "non_gaap", ambiguous: false };
  if (hasGaap) return { basis: "gaap", ambiguous: false };
  return { basis: "unspecified", ambiguous: false };
}

export function detectTableHeading(line: string): string | null {
  const re =
    /consolidated\s+(?:income\s+statement|statement\s+of\s+(?:profit|financial|cash)|balance\s+sheet)|综合损益表|综合收益表|资产负债表|现金流量表|financial\s+highlights|业绩摘要/i;
  return re.test(line) ? line.trim().slice(0, 100) : null;
}

export function extractPeriodTokens(text: string, explicitOnly = false): string[] {
  const periods = new Set<string>();
  for (const m of text.matchAll(/\b(?:FY\s*)?(20\d{2})\s*(Q[1-4])\b/gi)) {
    periods.add(`FY${m[1]} ${(m[2] ?? "").toUpperCase()}`);
  }
  for (const m of text.matchAll(/\b(Q[1-4])\s*(?:FY)?(20\d{2})\b/gi)) {
    periods.add(`FY${m[2]} ${(m[1] ?? "").toUpperCase()}`);
  }
  for (const m of text.matchAll(/\b([1-4])Q\s*(?:FY)?(20\d{2})\b/gi)) {
    periods.add(`FY${m[2]} Q${m[1]}`);
  }
  for (const m of text.matchAll(/\b([12]H)\s*(20\d{2})\b/gi)) {
    periods.add(`${(m[1] ?? "").toUpperCase()}${m[2]}`);
  }
  const years = explicitOnly ? /(?:FY\s*|(?=\d{4}年))(20\d{2})/gi : /(?<![\d/])(20\d{2})(?![\d/])/g;
  for (const m of text.matchAll(years)) {
    const fy = `FY${m[1]}`;
    if (![...periods].some((p) => p.includes(m[1] ?? ""))) periods.add(fy);
  }
  return [...periods];
}

export function isHeaderPeriodRow(line: string): string[] {
  if (detectMetric(line)) return [];
  const tokens = extractPeriodTokens(line);
  if (tokens.length === 1 && /^(?:(?:FY|Q[1-4]|[12]H|[\s\d年|])+)$/.test(line.toUpperCase()))
    return tokens;
  if (tokens.length < 2) return [];
  const isTabular =
    line.includes("|") ||
    /\s{2,}/.test(line) ||
    /\b(?:year\s+ended|fiscal|for\s+the\s+year)\b/i.test(line);
  return isTabular ? tokens : [];
}

export function parseSignedNumber(raw: string): number | null {
  const trimmed = raw.trim();
  const isParenNeg = trimmed.startsWith("(") && trimmed.endsWith(")");
  const num = Number(trimmed.replace(/[(),$\s]/g, "").replace("−", "-"));
  if (!Number.isFinite(num)) return null;
  return isParenNeg && num > 0 ? -num : num;
}

function findScaleConflictReason(
  banners: readonly UnitBanner[],
  currencies: readonly string[],
  mags: readonly number[],
  headerBanner: UnitBanner | null,
): string | null {
  if (banners.length > 1) return "同一行存在多个冲突单位标注。";
  if (currencies.length > 1) return "同一指标同时出现多种币种，存在口径歧义。";
  if (mags.length > 1) return "同一指标同时出现多个量级单位，存在换算歧义。";
  const b = banners[0];
  if (
    headerBanner &&
    ((currencies[0] && currencies[0] !== headerBanner.currency) ||
      (mags[0] && mags[0] !== headerBanner.multiplier) ||
      (b && b.multiplier !== headerBanner.multiplier))
  ) {
    return "行内币种或量级与表头单位冲突";
  }
  return null;
}

export function resolveInlineScale(
  text: string,
  unit: IntakeUnit,
  banner: UnitBanner | null,
): { currency: string | null; multiplier: number; conflicting: boolean; reason: string | null } {
  const banners = detectUnitBanners(text);
  const currencies = detectInlineCurrencies(text);
  const mags = detectInlineMagnitudes(text);
  const conflictReason = findScaleConflictReason(banners, currencies, mags, banner);
  if (conflictReason) {
    return { currency: null, multiplier: 1, conflicting: true, reason: conflictReason };
  }
  const cur = banners[0]?.currency ?? currencies[0] ?? banner?.currency ?? null;
  if (unit === "pct") {
    return { currency: cur ?? "PCT", multiplier: 1, conflicting: false, reason: null };
  }
  if (unit === "per_share") {
    return {
      currency: cur,
      multiplier: 1,
      conflicting: false,
      reason: cur ? null : "每股指标缺少币种标注。",
    };
  }
  const denominated =
    /(?:HKD|CNY|USD|RMB|HK\$|US\$|人民币|港币|美元)\s*(?:\([\d,.]+\)|[-−]?[\d,.]+)(?=\s*(?:$|[.;:!?。，；|]))/i.test(
      text,
    );
  const mult = banners[0]?.multiplier ?? mags[0] ?? banner?.multiplier ?? (denominated ? 1 : null);
  if (!cur || mult === null) {
    return {
      currency: cur,
      multiplier: 1,
      conflicting: false,
      reason: "金额指标缺少明确币种或量级单位。",
    };
  }
  return { currency: cur, multiplier: mult, conflicting: false, reason: null };
}

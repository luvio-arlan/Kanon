import type { IntakeBasis, IntakeExtractedCandidate } from "@kanon/core";
import {
  detectBasis,
  detectMetric,
  extractPeriodTokens,
  type MetricMatch,
  parseSignedNumber,
  resolveInlineScale,
  type TableContext,
} from "./intake-rules";

const NUMERIC_TOKEN_RE =
  /(?<![a-zA-Z0-9.])(\(\s*\d[\d,]*(?:\.\d+)?\s*\)|[-−]?\d[\d,]*(?:\.\d+)?)(?![a-zA-Z0-9]|\.\d)/g;

function extractValueTokensFromText(text: string, explicitOnly: boolean): number[] {
  const withoutPeriods = text
    .replace(/\b[12]H\s*20\d{2}\b/gi, " ")
    .replace(
      /\b(?:Q[1-4]|[1-4]Q)\s*(?:FY)?20\d{2}\b|\b(?:FY\s*20\d{2}(?:\s*Q[1-4])?|20\d{2}\s*Q[1-4])\b|20\d{2}年/gi,
      " ",
    )
    .replace(/['’]000\b/g, " ");
  const withoutYears = explicitOnly
    ? withoutPeriods
    : withoutPeriods.replace(/\b(?:20|19)\d{2}\b/g, " ");
  const values: number[] = [];
  for (const m of withoutYears.matchAll(NUMERIC_TOKEN_RE)) {
    const parsed = parseSignedNumber(m[1] ?? "");
    if (parsed !== null) values.push(parsed);
  }
  return values;
}

function buildAmbiguousCandidate(params: {
  docVersion: string;
  page: number;
  tableOrRow: string;
  quote: string;
  metric: MetricMatch;
  currency: string;
  period: string;
  basis: IntakeBasis;
  reason: string;
}): IntakeExtractedCandidate {
  return {
    docVersion: params.docVersion,
    page: params.page,
    tableOrRow: params.tableOrRow.slice(0, 160),
    quote: params.quote.slice(0, 800),
    metric: params.metric.metric,
    value: null,
    unit: params.metric.unit,
    currency: params.currency,
    period: params.period,
    basis: params.basis,
    status: "ambiguous",
    reason: params.reason,
  };
}

interface AlignInput {
  docVersion: string;
  page: number;
  tableOrRow: string;
  quote: string;
  metric: MetricMatch;
  nums: number[];
  rowPeriods: string[];
  headerPeriods: string[];
  currency: string;
  multiplier: number;
  basis: IntakeBasis;
}

function findPeriodAmbiguity(input: AlignInput): { period: string; reason: string } | null {
  const { nums, rowPeriods, headerPeriods } = input;
  if (rowPeriods.length > 1 && nums.length === 1) {
    return {
      period: rowPeriods.join(" / ").slice(0, 40),
      reason: "单个数值对应多个期间标签，无法确定归属期间。",
    };
  }
  const periods = rowPeriods.length > 0 ? rowPeriods : headerPeriods;
  if (periods.length === 0) {
    return { period: "UNSPECIFIED", reason: "缺少明确会计期间标签。" };
  }
  if (headerPeriods.length > 1 && nums.length !== headerPeriods.length) {
    return {
      period: headerPeriods.join(" / ").slice(0, 40),
      reason: "数值列数与表头期间列数不匹配",
    };
  }
  return null;
}

function alignNumbersWithPeriods(input: AlignInput): IntakeExtractedCandidate[] {
  const ambiguity = findPeriodAmbiguity(input);
  if (ambiguity) return [buildAmbiguousCandidate({ ...input, ...ambiguity })];
  const periods = input.rowPeriods.length > 0 ? input.rowPeriods : input.headerPeriods;
  const pairCount = Math.min(input.nums.length, periods.length);
  const out: IntakeExtractedCandidate[] = [];
  for (let i = 0; i < pairCount; i += 1) {
    const rawNum = input.nums[i];
    const period = periods[i];
    if (rawNum === undefined || !period) continue;
    out.push({
      docVersion: input.docVersion,
      page: input.page,
      tableOrRow: input.tableOrRow.slice(0, 160),
      quote: input.quote.slice(0, 800),
      metric: input.metric.metric,
      value: Number((rawNum * input.multiplier).toFixed(4)),
      unit: input.metric.unit,
      currency: input.currency,
      period: period.slice(0, 40),
      basis: input.basis,
      status: "ready",
      reason: null,
    });
  }
  return out;
}

function buildScaleOrBasisAmbiguity(params: {
  docVersion: string;
  page: number;
  tableOrRow: string;
  quote: string;
  metric: MetricMatch;
  fallbackPeriod: string;
  basis: IntakeBasis;
  basisAmbiguous: boolean;
  conflictingBanners: boolean;
  scale: ReturnType<typeof resolveInlineScale>;
}): IntakeExtractedCandidate | null {
  const { scale, conflictingBanners, basisAmbiguous } = params;
  if (conflictingBanners || scale.reason || !scale.currency) {
    const reason = conflictingBanners
      ? "表格存在冲突单位表头，拒绝自动换算。"
      : (scale.reason ?? "单位或币种缺失，存在歧义。");
    return buildAmbiguousCandidate({
      ...params,
      currency: scale.currency ?? "UNKNOWN",
      period: params.fallbackPeriod,
      reason,
    });
  }
  if (basisAmbiguous) {
    return buildAmbiguousCandidate({
      ...params,
      currency: scale.currency,
      period: params.fallbackPeriod,
      basis: "unspecified",
      reason: "同一数值同时混用 IFRS/Non-IFRS 或 GAAP/Non-GAAP 口径，拒绝猜测。",
    });
  }
  return null;
}

function rowValueReason(line: string, metric: MetricMatch, absolute: boolean) {
  if (/\d+(?:\.\d+)?\s*(?:%|billion|million|b|m|亿|万)?\s*(?:to|–|-|~|至)\s*\d+/i.test(line))
    return "区间数值需人工核对上下限";
  if (metric.unit !== "pct") return null;
  if (
    /\bbps\b|基点/i.test(line) ||
    !/%|percent|百分点/i.test(line) ||
    (!absolute && /improved by|expanded by|increased by|decreased by|提升|下降/i.test(line))
  )
    return "利润率变动幅度或基点(bps)不可直接作为绝对水平";
  return null;
}

function rowBasis(line: string, inheritedBasis: IntakeBasis, ctx: TableContext) {
  const basisRes = detectBasis(line);
  const fallback = inheritedBasis === "unspecified" ? ctx.defaultBasis : inheritedBasis;
  const basis = basisRes.basis === "unspecified" ? fallback : basisRes.basis;
  return {
    basis,
    basisAmbiguous:
      basisRes.ambiguous || (ctx.conflictingBasis && basisRes.basis === "unspecified"),
  };
}
export function extractCandidatesFromRow(
  line: string,
  page: number,
  docVersion: string,
  ctx: TableContext,
  inheritedPeriod?: string,
  inheritedBasis: IntakeBasis = "unspecified",
): IntakeExtractedCandidate[] {
  const metric = detectMetric(line);
  const quote = line.trim();
  if (!metric) return [];
  const explicitOnly = ctx.headerPeriods.length > 0 && /[|\t]|\s{2,}/.test(line);
  const level = /(?:\bto|至)\s*(\d+(?:\.\d+)?)\s*(?:%|percent|百分点)/i.exec(line);
  const nums =
    metric.unit === "pct" && level
      ? [Number(level[1])]
      : extractValueTokensFromText(line, explicitOnly);
  const reason = rowValueReason(line, metric, Boolean(level));
  if (!nums.length && !reason) return [];
  const rowPeriods = extractPeriodTokens(line, explicitOnly);
  if (!rowPeriods.length && inheritedPeriod) rowPeriods.push(inheritedPeriod);
  const { basis, basisAmbiguous } = rowBasis(line, inheritedBasis, ctx);
  const tableOrRow = `${ctx.tableName} · ${metric.label}`;
  const fallbackPeriod = rowPeriods[0] ?? ctx.headerPeriods[0] ?? "UNSPECIFIED";
  const scale = resolveInlineScale(line, metric.unit, ctx.unitBanner);
  scale.reason = reason ?? scale.reason;
  const shared = { docVersion, page, tableOrRow, quote, metric, basis };
  const amb = buildScaleOrBasisAmbiguity({
    ...shared,
    fallbackPeriod,
    basisAmbiguous,
    conflictingBanners: ctx.conflictingBanners,
    scale,
  });
  if (amb) return [amb];
  return alignNumbersWithPeriods({
    ...shared,
    nums,
    rowPeriods,
    headerPeriods: ctx.headerPeriods,
    currency: scale.currency ?? "UNKNOWN",
    multiplier: scale.multiplier,
  });
}

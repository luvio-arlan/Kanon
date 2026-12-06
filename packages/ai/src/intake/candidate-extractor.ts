import type { IntakeExtractedCandidate, IntakeSourceKind } from "@kanon/core";
import {
  detectBasis,
  detectMetric,
  detectTableHeading,
  detectUnitBanners,
  extractPeriodTokens,
  isHeaderPeriodRow,
  type TableContext,
} from "./intake-rules";
import { type ExtractedPdfPage, extractDigitalPdfPages } from "./pdf-extractor";
import { extractCandidatesFromRow } from "./row-extractor";

export class IntakeAuthorizationError extends Error {
  readonly code = "unauthorized_document" as const;

  constructor(message: string) {
    super(message);
    this.name = "IntakeAuthorizationError";
  }
}

export interface ExtractIntakeParams {
  title: string;
  sourceKind: IntakeSourceKind;
  docVersion: string;
  authorized: boolean;
  allowOutboundLlm?: boolean;
  text?: string;
  pdfBytes?: Uint8Array;
  pdfBase64?: string;
}

export interface ExtractIntakeResult {
  pageCount: number;
  excerpt: string;
  candidates: IntakeExtractedCandidate[];
  notice?: string;
}

const PDF_FAILURE_NOTICES: Readonly<Record<string, string>> = {
  encrypted_pdf: "加密 PDF 暂不支持本地解析，未生成任何候选数据。",
  scanned_or_empty_pdf:
    "未检测到可提取文本层（可能为扫描件或空白 PDF），系统拒绝猜测，请改用数字原生 PDF 或手工录入。",
  invalid_pdf: "无效的 PDF 文件头，无法解析。",
};

function splitTextIntoPages(rawText: string): ExtractedPdfPage[] {
  const normalized = rawText.replace(/\r\n/g, "\n").trim();
  if (!normalized) return [];
  if (normalized.includes("\f")) {
    return normalized
      .split("\f")
      .map((chunk, idx) => ({ page: idx + 1, text: chunk.trim() }))
      .filter((p) => p.text.length > 0);
  }
  const matches = [...normalized.matchAll(/^---\s*Page\s+(\d+)\s*---\s*$/gim)];
  if (matches.length === 0) return [{ page: 1, text: normalized }];
  const pages: ExtractedPdfPage[] = [];
  for (let i = 0; i < matches.length; i += 1) {
    const cur = matches[i];
    if (!cur) continue;
    const text = normalized
      .slice((cur.index ?? 0) + cur[0].length, matches[i + 1]?.index ?? normalized.length)
      .trim();
    const pageNum = Number(cur[1]);
    if (text && Number.isFinite(pageNum) && pageNum >= 1) pages.push({ page: pageNum, text });
  }
  return pages.length > 0 ? pages : [{ page: 1, text: normalized }];
}

function resolvePagesFromParams(params: ExtractIntakeParams): {
  pages: ExtractedPdfPage[];
  pageCount: number;
  notice?: string;
} {
  const pdfBytes =
    params.pdfBytes ??
    (params.pdfBase64 ? Uint8Array.from(Buffer.from(params.pdfBase64, "base64")) : null);
  if (pdfBytes && pdfBytes.byteLength > 0) {
    const res = extractDigitalPdfPages(pdfBytes);
    if (!res.ok) {
      return {
        pages: [],
        pageCount: Math.max(1, res.pageCount),
        notice: PDF_FAILURE_NOTICES[res.reason] ?? "PDF 解析失败。",
      };
    }
    return { pages: res.pages, pageCount: res.pageCount };
  }
  const pages = splitTextIntoPages(params.text ?? "");
  return { pages, pageCount: Math.max(1, pages.length) };
}

function updateContextFromLine(line: string, ctx: TableContext) {
  const heading = detectTableHeading(line);
  if (heading) {
    Object.assign(ctx, {
      tableName: heading,
      unitBanner: null,
      conflictingBanners: false,
      headerPeriods: [],
      defaultBasis: "unspecified",
      conflictingBasis: false,
    });
  }
  const isDataRow = detectMetric(line) !== null;
  if (!isDataRow) {
    const banners = detectUnitBanners(line);
    if (banners.length > 1) {
      ctx.conflictingBanners = true;
      ctx.unitBanner = null;
    } else if (banners[0]) {
      ctx.unitBanner = banners[0];
      ctx.conflictingBanners = false;
    }
    const b = detectBasis(line);
    if (b.ambiguous) ctx.conflictingBasis = true;
    if (!b.ambiguous && b.basis !== "unspecified") ctx.defaultBasis = b.basis;
  }
  const headerPeriods = isHeaderPeriodRow(line);
  if (headerPeriods.length) ctx.headerPeriods = headerPeriods;
}

function splitTranscriptClauses(line: string): string[] {
  const parts = line
    .split(/[，；;]/)
    .map((p) => p.trim())
    .filter((p) => p.length >= 6);
  if (parts.length <= 1) return [line];
  return parts;
}

function lineCandidates(
  line: string,
  page: number,
  docVersion: string,
  sourceKind: IntakeSourceKind,
  ctx: TableContext,
) {
  const out: IntakeExtractedCandidate[] = [];
  const segments =
    sourceKind === "earnings_transcript" && /[，；;]/.test(line)
      ? splitTranscriptClauses(line)
      : [line];
  const periods = segments.length > 1 ? extractPeriodTokens(line) : [];
  const basis = segments.length > 1 ? detectBasis(line).basis : "unspecified";
  for (const seg of segments) {
    out.push(
      ...extractCandidatesFromRow(
        seg,
        page,
        docVersion,
        ctx,
        periods.length === 1 ? periods[0] : undefined,
        basis,
      ),
    );
  }
  return out;
}
function extractPageCandidates(
  pg: ExtractedPdfPage,
  sourceKind: IntakeSourceKind,
  docVersion: string,
): IntakeExtractedCandidate[] {
  const ctx: TableContext = {
    tableName: sourceKind === "earnings_transcript" ? "Transcript" : "Statement",
    unitBanner: null,
    conflictingBanners: false,
    headerPeriods: [],
    defaultBasis: "unspecified",
    conflictingBasis: false,
  };
  const out: IntakeExtractedCandidate[] = [];
  const lines = pg.text
    .split(/\n+|(?<=[.!?。！？])\s+/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);
  for (const line of lines) {
    updateContextFromLine(line, ctx);
    out.push(...lineCandidates(line, pg.page, docVersion, sourceKind, ctx));
  }
  return out;
}

const MAX_INTAKE_CANDIDATES = 1_000;

function dedupeCandidates(items: IntakeExtractedCandidate[]): IntakeExtractedCandidate[] {
  const seen = new Set<string>();
  const out: IntakeExtractedCandidate[] = [];
  for (const item of items) {
    const disc =
      item.status === "ambiguous" ? `amb:${item.quote}` : String(item.value ?? item.status);
    const key = `${item.page}|${item.metric}|${item.period}|${item.basis}|${disc}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(item);
    if (out.length >= MAX_INTAKE_CANDIDATES) break;
  }
  return out;
}

export function extractVerifiableDocumentIntake(params: ExtractIntakeParams): ExtractIntakeResult {
  if (!params.authorized && params.allowOutboundLlm) {
    throw new IntakeAuthorizationError("未获授权文档禁止外发至外部模型。");
  }
  const { pages, pageCount, notice } = resolvePagesFromParams(params);
  const allCandidates: IntakeExtractedCandidate[] = [];
  for (const pg of pages) {
    allCandidates.push(...extractPageCandidates(pg, params.sourceKind, params.docVersion));
  }
  const excerpt = pages
    .map((p) => `[P.${p.page}] ${p.text}`)
    .join("\n")
    .slice(0, 1200);
  return {
    pageCount,
    excerpt,
    candidates: dedupeCandidates(allCandidates),
    ...(notice ? { notice } : {}),
  };
}

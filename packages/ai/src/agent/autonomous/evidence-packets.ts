import type { SegmentReport } from "@kanon/core";
import { wrapUntrustedEvidence } from "../../copilot/safe-provider-fetch";
import { allowsModelRetrieval, type SearchableFilingChunk } from "../../retrieval/hybrid-search";

interface RedlineExcerpt {
  kind: string;
  text?: string;
  currentText?: string;
  previousText?: string;
  severity?: string;
  tokens?: readonly { op: string; text: string }[];
}

export interface AgentRedlineSummary {
  currentAccession: string;
  previousAccession: string;
  sectionCode: string;
  status: string;
  stats: { added: number; removed: number; modified: number } | null;
  changes: readonly RedlineExcerpt[];
}

export interface AgentPitRestatementSummary {
  concept: string;
  periodEnd: string;
  originalValue: number;
  restatedValue: number;
  restatedAccession: string;
  deltaPct?: number;
}

export interface AgentForecastSummary {
  question: string;
  probabilities: readonly number[];
  resolveBy: string;
  resolvedOutcomeIndex: number | null;
  resolvedAt: string | null;
}

export interface AgentFtsChunkSummary extends SearchableFilingChunk {
  rank?: number;
}

export interface ExtendedIntel {
  latestRedline?: AgentRedlineSummary | null;
  latestSegmentReport?: SegmentReport | null;
  pitRestatements?: readonly AgentPitRestatementSummary[];
  pitFactCount?: number;
  forecasts?: readonly AgentForecastSummary[];
  ftsChunks?: readonly AgentFtsChunkSummary[];
}

function changeExcerpt(change: RedlineExcerpt) {
  const text =
    [change.previousText, change.currentText].filter(Boolean).join(" → ") ||
    change.text ||
    change.tokens
      ?.filter((t) => t.op !== "eq")
      .map((t) => `${t.op}: ${t.text}`)
      .join(" ") ||
    "";
  return `${change.kind} ${change.severity ?? ""}: ${text.slice(0, 200)}`;
}

export function formatRedlinePacket(redline: ExtendedIntel["latestRedline"]) {
  if (!redline) return "";
  const { stats } = redline;
  const counts = stats ? ` +${stats.added} −${stats.removed} 修改=${stats.modified}` : "";
  return wrapUntrustedEvidence(
    "年报红线变更",
    [
      `${redline.previousAccession} → ${redline.currentAccession} · ${redline.sectionCode} · ${redline.status}${counts}`,
      ...redline.changes.slice(0, 6).map(changeExcerpt),
    ].join("\n"),
  );
}

export function formatSegmentsPacket(report: ExtendedIntel["latestSegmentReport"]) {
  if (!report) return "";
  const lines = report.lines
    .filter((l) => l.kind === "segment")
    .sort((a, b) => (b.revenue ?? -Infinity) - (a.revenue ?? -Infinity))
    .slice(0, 6);
  return wrapUntrustedEvidence(
    "分部报告",
    [
      `${report.accession} · ${report.periodEnd} · ${report.axis} · ${report.currency} · ${report.status} diffPct=${report.diffPct ?? "—"} profitConcept=${report.profitConcept ?? "—"} profitIsStandard=${report.profitIsStandard} profitReconciled=${report.profitReconciled ?? "—"}`,
      ...lines.map(
        (l) => `${l.label}: revenue=${l.revenue ?? "—"}, profit=${l.operatingIncome ?? "—"}`,
      ),
    ].join("\n"),
  );
}

export function formatPitRestatementsPacket(
  rows: ExtendedIntel["pitRestatements"] = [],
  count = 0,
) {
  if (!count && !rows.length) return "";
  return [
    `PIT 年度营收记录=${count}，重述=${rows.length}`,
    ...rows
      .slice(0, 6)
      .map(
        (r) =>
          `${r.concept} ${r.periodEnd}: ${r.originalValue} → ${r.restatedValue} (${r.deltaPct ?? "—"}%) [${r.restatedAccession}]`,
      ),
  ].join("\n");
}

export function formatForecastsPacket(rows: ExtendedIntel["forecasts"] = []) {
  return wrapUntrustedEvidence(
    "概率预测",
    rows
      .slice(0, 6)
      .map((r) => {
        const state = r.resolvedAt
          ? `已结算 ${r.resolvedAt} outcomeIndex=${r.resolvedOutcomeIndex}`
          : "未结算";
        const probabilities = r.probabilities
          .map((p) => `${Number((p * 100).toFixed(2))}%`)
          .join("/");
        return `${r.question.slice(0, 180)}: ${probabilities} · 到期 ${r.resolveBy} · ${state}`;
      })
      .join("\n"),
  );
}

export function ftsCitation(chunk: AgentFtsChunkSummary) {
  return `${chunk.accession} · ${chunk.sectionCode} · ¶${chunk.paraIndex + 1}`;
}

export function formatFtsChunksPacket(chunks: ExtendedIntel["ftsChunks"] = []) {
  return wrapUntrustedEvidence(
    "FTS 全文检索命中",
    chunks
      .filter(allowsModelRetrieval)
      .slice(0, 6)
      .map((c) => `[${ftsCitation(c)}] ${c.text.slice(0, 220)}`)
      .join("\n"),
  );
}

export function formatExtendedIntelPacket(ctx: ExtendedIntel) {
  return [
    formatRedlinePacket(ctx.latestRedline),
    formatSegmentsPacket(ctx.latestSegmentReport),
    formatPitRestatementsPacket(ctx.pitRestatements, ctx.pitFactCount),
    formatForecastsPacket(ctx.forecasts),
    formatFtsChunksPacket(ctx.ftsChunks),
  ]
    .filter(Boolean)
    .join("\n");
}

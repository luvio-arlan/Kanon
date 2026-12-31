import { type ComparedFiling, hasLocalOnlyMarker, type SegmentReport } from "@kanon/core";
import { redactUntrustedTags, wrapUntrustedEvidence } from "../../copilot/safe-provider-fetch";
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
  current?: ComparedFiling;
  previous?: ComparedFiling;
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

function formatPacketBlock(label: string, body: string, wrap: boolean): string {
  const cleaned = redactUntrustedTags(body);
  if (!cleaned) return "";
  return wrap ? wrapUntrustedEvidence(label, body) : `[${label}]\n${cleaned}`;
}

export function formatRedlinePacket(redline: ExtendedIntel["latestRedline"], wrap = true) {
  if (!redline || hasLocalOnlyMarker(redline)) return "";
  const { stats } = redline;
  const counts = stats ? ` +${stats.added} −${stats.removed} 修改=${stats.modified}` : "";
  return formatPacketBlock(
    "申报文件措辞对比",
    [
      `${redline.previousAccession} → ${redline.currentAccession} · ${redline.sectionCode} · ${redline.status}${counts}`,
      ...(redline.current && redline.previous
        ? [
            `申报日 ${redline.previous.form} ${redline.previous.filedAt} → ${redline.current.form} ${redline.current.filedAt}，删去措辞不能证明风险消失`,
          ]
        : []),
      ...redline.changes.slice(0, 6).map(changeExcerpt),
    ].join("\n"),
    wrap,
  );
}

export function formatSegmentsPacket(report: ExtendedIntel["latestSegmentReport"], wrap = true) {
  if (!report) return "";
  const lines = report.lines
    .filter((l) => l.kind === "segment")
    .sort((a, b) => (b.revenue ?? -Infinity) - (a.revenue ?? -Infinity))
    .slice(0, 6);
  return formatPacketBlock(
    "分部报告",
    [
      `${report.accession} · ${report.periodEnd} · ${report.axis} · ${report.currency} · ${report.status} diffPct=${report.diffPct ?? "—"} profitConcept=${report.profitConcept ?? "—"} profitIsStandard=${report.profitIsStandard} profitReconciled=${report.profitReconciled ?? "—"}`,
      ...lines.map(
        (l) => `${l.label}: revenue=${l.revenue ?? "—"}, profit=${l.operatingIncome ?? "—"}`,
      ),
    ].join("\n"),
    wrap,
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

export function formatForecastsPacket(rows: ExtendedIntel["forecasts"] = [], wrap = true) {
  return formatPacketBlock(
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
    wrap,
  );
}

export function ftsCitation(chunk: AgentFtsChunkSummary) {
  return `${chunk.accession} · ${chunk.sectionCode} · ¶${chunk.paraIndex + 1}`;
}

export function formatFtsChunksPacket(chunks: ExtendedIntel["ftsChunks"] = [], wrap = true) {
  return formatPacketBlock(
    "FTS 全文检索命中",
    chunks
      .filter(allowsModelRetrieval)
      .slice(0, 6)
      .map((c) => `[${ftsCitation(c)}] ${c.text.slice(0, 220)}`)
      .join("\n"),
    wrap,
  );
}

export function formatExtendedIntelPacket(ctx: ExtendedIntel, wrap = true) {
  return [
    formatRedlinePacket(ctx.latestRedline, wrap),
    formatSegmentsPacket(ctx.latestSegmentReport, wrap),
    formatPitRestatementsPacket(ctx.pitRestatements, ctx.pitFactCount),
    formatForecastsPacket(ctx.forecasts, wrap),
    formatFtsChunksPacket(ctx.ftsChunks, wrap),
  ]
    .filter(Boolean)
    .join("\n");
}

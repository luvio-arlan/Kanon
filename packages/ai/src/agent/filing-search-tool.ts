import type { ResearchNote, SecFilingReaderResponse, SecSnapshot, ThesisDetail } from "@kanon/core";
import { INTAKE_LOCAL_ONLY_MARKER } from "@kanon/core";
import { reviewHypotheses } from "../research-review";
import { expandLexiconTerms } from "../retrieval/fin-lexicon";
import { countBuySideSignals } from "../sec/filing-text-parser";
import type { ResearchToolOutput } from "./types";

export interface FilingExcerptMatch {
  score: number;
  text: string;
  citation: string;
}

function tokenizeText(raw: string): string[] {
  const parts = raw
    .toLowerCase()
    .split(/[^a-z0-9\u4e00-\u9fff]+/i)
    .filter((t) => t.length >= 2);
  const tokens: string[] = [];
  for (const part of parts) {
    tokens.push(part);
    if (/^[\u4e00-\u9fff]{3,}$/.test(part)) {
      for (let i = 0; i < part.length - 1; i += 1) {
        tokens.push(part.slice(i, i + 2));
      }
    }
  }
  return tokens;
}

function expandBilingualFinanceQuery(raw: string): string[] {
  const { englishTerms } = expandLexiconTerms(raw);
  const expanded = tokenizeText(englishTerms.join(" "));
  return [...new Set([...expanded, ...tokenizeText(raw)])];
}

function appendFilingChunks(
  doc: SecFilingReaderResponse,
  chunks: Array<{ text: string; citation: string }>,
) {
  for (const sec of doc.sections) {
    sec.paragraphs.forEach((para, idx) => {
      chunks.push({
        text: para,
        citation: `${doc.form} (${doc.filingDate}) · ${sec.heading} · ¶${idx + 1}`,
      });
    });
  }
  for (const [i, added] of (doc.diff?.addedSnippets ?? []).entries()) {
    chunks.push({
      text: added,
      citation: `${doc.form} (${doc.filingDate}) · 跨期新增措辞 · ¶${i + 1}`,
    });
  }
}

function appendNoteChunks(note: ResearchNote, chunks: Array<{ text: string; citation: string }>) {
  if (JSON.stringify(note).includes(INTAKE_LOCAL_ONLY_MARKER)) return;
  const label = `${note.periodLabel} · ${note.title}`;
  for (const [i, line] of note.content
    .split(/\n+/)
    .map((l) => l.trim())
    .entries()) {
    if (line.length >= 6) chunks.push({ text: line, citation: `${label} · ¶${i + 1}` });
  }
  if (note.guidancePromised.trim()) {
    chunks.push({
      text: `指引指标 ${note.guidanceMetric}：承诺 ${note.guidancePromised}；兑现 ${note.guidanceDelivered || "待追踪"}`,
      citation: `${label} · 指引兑现`,
    });
  }
}

function buildSearchCorpus(
  filings: readonly SecFilingReaderResponse[],
  sourceText?: string,
  researchNotes?: readonly ResearchNote[],
): Array<{ text: string; citation: string }> {
  const chunks: Array<{ text: string; citation: string }> = [];
  for (const doc of filings) appendFilingChunks(doc, chunks);
  for (const note of researchNotes ?? []) appendNoteChunks(note, chunks);
  if (!sourceText?.trim() || sourceText.includes(INTAKE_LOCAL_ONLY_MARKER)) return chunks;
  for (const [i, line] of sourceText
    .split(/\n+/)
    .map((l) => l.trim())
    .entries()) {
    if (line.length >= 6)
      chunks.push({ text: line, citation: `电话会 / 一阶粘贴原文 · ¶${i + 1}` });
  }
  return chunks;
}

function scoreBm25Lite(
  doc: { lower: string; tokens: string[]; text: string },
  queryTerms: readonly string[],
  avgDocLen: number,
  idfMap: ReadonlyMap<string, number>,
): number {
  const { text, lower, tokens: docTokens } = doc;
  if (docTokens.length === 0) return 0;
  const freq = new Map<string, number>();
  for (const tok of docTokens) freq.set(tok, (freq.get(tok) ?? 0) + 1);

  const k1 = 1.4;
  const b = 0.65;
  let score = 0;
  for (const q of queryTerms) {
    const tf = freq.get(q) ?? (lower.includes(q) ? 0.6 : 0);
    if (tf <= 0) continue;
    const idf = idfMap.get(q) ?? 1;
    const norm = (tf * (k1 + 1)) / (tf + k1 * (1 - b + (b * docTokens.length) / avgDocLen));
    score += idf * norm;
  }
  if (score <= 0) return 0;
  return score + Math.min(2, countBuySideSignals(text) * 0.35);
}

export function searchFilingExcerpts(params: {
  query: string;
  filings?: readonly SecFilingReaderResponse[];
  researchNotes?: readonly ResearchNote[];
  sourceText?: string;
  limit?: number;
}): FilingExcerptMatch[] {
  const corpus = buildSearchCorpus(params.filings ?? [], params.sourceText, params.researchNotes);
  if (corpus.length === 0) return [];
  const terms = expandBilingualFinanceQuery(params.query).slice(0, 32);
  if (terms.length === 0) return [];

  const docs = corpus.map((item) => ({
    ...item,
    lower: item.text.toLowerCase(),
    tokens: tokenizeText(item.text),
  }));
  const avgLen = docs.reduce((sum, d) => sum + Math.max(8, d.tokens.length), 0) / docs.length;
  const idfMap = new Map<string, number>();
  for (const q of terms) {
    const df = docs.reduce((n, d) => n + Number(d.lower.includes(q)), 0);
    idfMap.set(q, Math.log(1 + (corpus.length - df + 0.5) / (df + 0.5)));
  }

  const seen = new Set<string>();
  return docs
    .map((item) => ({
      text: item.text,
      citation: item.citation,
      score: scoreBm25Lite(item, terms, avgLen, idfMap),
    }))
    .filter((m) => m.score > 0.35)
    .sort((a, b) => b.score - a.score)
    .filter((hit) => {
      const key = hit.text.replace(/\s+/g, " ").trim();
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .slice(0, params.limit ?? 4);
}

export function runFilingExcerptsTool(params: {
  thesis: ThesisDetail;
  secSnapshot?: SecSnapshot | null;
  cachedFilings?: readonly SecFilingReaderResponse[];
  researchNotes?: readonly ResearchNote[];
  sourceText?: string;
}): ResearchToolOutput {
  const rows = reviewHypotheses(params.thesis, params.secSnapshot ?? null);
  const query = [
    rows[0]?.conflict?.topic,
    ...rows.map((r) => r.hypothesis.metricLabel),
    params.thesis.businessFilter.keyDebate,
    ...rows.map((r) => r.hypothesis.title),
    params.thesis.businessFilter.variantPerception,
  ].join(" ");
  const hits = searchFilingExcerpts({
    query,
    filings: params.cachedFilings,
    researchNotes: params.researchNotes,
    sourceText: params.sourceText,
    limit: 3,
  });
  if (hits.length === 0) {
    return {
      finding: `现有资料未命中 ${params.thesis.ticker} 的复核问题，请补充披露原文或调整检索词。`,
      citation: `SEC 原文检索引擎 · ${params.thesis.ticker}（未命中）`,
    };
  }
  const summary = hits
    .map((h, i) => `(${i + 1}) [${h.citation}] ${h.text.slice(0, 140)}…`)
    .join(" ");
  return {
    finding: `跨语种检索命中 ${hits.length} 条相关资料：${summary}`,
    citation: hits[0]?.citation ?? `${params.thesis.ticker} SEC Filing`,
  };
}

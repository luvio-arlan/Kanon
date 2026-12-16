import { INTAKE_LOCAL_ONLY_MARKER } from "@kanon/core";
import { type PlannedPeriodRef, planBilingualQuery } from "./query-plan";

export interface SearchableFilingChunk {
  id: string;
  accession: string;
  sectionCode: string;
  paraIndex: number;
  text: string;
  documentUrl?: string;
  rank?: number;
}

export interface HybridSearchHit {
  chunk: SearchableFilingChunk;
  rrfScore: number;
  bm25Score: number;
  deepLinkUrl: string | null;
}

const STOP_WORDS = new Set([
  "the",
  "and",
  "for",
  "with",
  "that",
  "this",
  "from",
  "have",
  "will",
  "were",
  "are",
  "our",
  "was",
  "not",
  "its",
  "has",
  "had",
]);

function addCjkBigrams(segment: string, emit: (tok: string) => void): void {
  const runs = segment.match(/[\u4e00-\u9fff]{2,}/g) ?? [];
  for (const run of runs) {
    for (let i = 0; i < run.length - 1; i += 1) {
      emit(run.slice(i, i + 2));
    }
  }
}

function formatPeriodMarkers(periods: readonly PlannedPeriodRef[]): string[] {
  const markers = new Set<string>();
  for (const p of periods) {
    if (p.fiscalPeriod && p.fiscalYear !== null) {
      markers.add(`${p.fiscalPeriod}${p.fiscalYear}`);
      markers.add(`${p.fiscalPeriod} ${p.fiscalYear}`);
    } else if (p.fiscalPeriod) {
      markers.add(p.fiscalPeriod);
    }
    if (p.fiscalYear !== null) markers.add(String(p.fiscalYear));
  }
  return [...markers];
}

function tokenizeQuery(text: string): { terms: string[]; periods: string[] } {
  const plan = planBilingualQuery(text);
  const tokens = new Set(tokenizeDocument([text, ...plan.englishTerms].join(" ")));
  return { terms: [...tokens], periods: formatPeriodMarkers(plan.periods) };
}

function lightStemEnglish(tok: string): string {
  if (!/^[a-z]{5,}$/.test(tok)) return tok;
  if (tok.endsWith("ies")) return `${tok.slice(0, -3)}y`;
  if (tok.endsWith("ing") && tok.length >= 6) return tok.slice(0, -3);
  if (tok.endsWith("ed")) {
    const base = tok.slice(0, -2);
    return /[scg]$/.test(base) ? `${base}e` : base;
  }
  if (tok.endsWith("es")) return tok.slice(0, -1);
  return tok.endsWith("s") && !tok.endsWith("ss") ? tok.slice(0, -1) : tok;
}

function tokenizeDocument(text: string): string[] {
  const out: string[] = [];
  for (const tok of text.toLowerCase().split(/[^a-z0-9\u4e00-\u9fff]+/)) {
    if (tok.length < 2 || STOP_WORDS.has(tok)) continue;
    out.push(tok);
    const stem = lightStemEnglish(tok);
    if (stem !== tok && stem.length >= 3) out.push(stem);
    addCjkBigrams(tok, (bi) => out.push(bi));
  }
  return out;
}

function scoreBm25Chunk(
  queryTerms: readonly string[],
  docTerms: readonly string[],
  avgDocLen: number,
  df: ReadonlyMap<string, number>,
  totalDocs: number,
): number {
  const k1 = 1.2;
  const b = 0.75;
  const tf = new Map<string, number>();
  for (const t of docTerms) tf.set(t, (tf.get(t) ?? 0) + 1);
  let score = 0;
  for (const term of queryTerms) {
    const freq = tf.get(term) ?? 0;
    if (freq === 0) continue;
    const docFreq = df.get(term) ?? 0;
    const idf = Math.log(1 + (totalDocs - docFreq + 0.5) / (docFreq + 0.5));
    const norm = freq + k1 * (1 - b + (b * docTerms.length) / Math.max(1, avgDocLen));
    score += idf * ((freq * (k1 + 1)) / norm);
  }
  return score;
}

export function buildSecTextFragmentUrl(
  documentUrl: string | undefined,
  text: string,
): string | null {
  if (!documentUrl?.startsWith("https://")) return null;
  const words = text.replace(/\s+/g, " ").trim().split(" ").filter(Boolean);
  if (words.length < 4) return documentUrl;
  const fragment = words.slice(0, Math.min(8, words.length)).join(" ");
  return `${documentUrl.split("#")[0]}#:~:text=${encodeURIComponent(fragment)}`;
}

export function allowsModelRetrieval(chunk: SearchableFilingChunk) {
  return ![chunk.accession, chunk.sectionCode, chunk.text].some((s) =>
    s.includes(INTAKE_LOCAL_ONLY_MARKER),
  );
}

function buildRankMap(items: ReadonlyArray<{ idx: number; score: number }>): Map<number, number> {
  const ranked = items.filter((s) => s.score > 0).sort((a, b) => b.score - a.score);
  const map = new Map<number, number>();
  for (let rank = 0; rank < ranked.length; rank += 1) {
    const item = ranked[rank];
    if (item) map.set(item.idx, rank + 1);
  }
  return map;
}

export function hybridSearchChunks(params: {
  query: string;
  chunks: readonly SearchableFilingChunk[];
  topK?: number;
}): HybridSearchHit[] {
  const { query } = params;
  const chunks = params.chunks.filter(allowsModelRetrieval);
  const topK = Math.max(1, Math.min(25, params.topK ?? 6));
  if (chunks.length === 0) return [];
  const { terms: queryTerms, periods } = tokenizeQuery(query);
  const tokenizedDocs = chunks.map((c) => tokenizeDocument(c.text));
  const avgLen =
    tokenizedDocs.reduce((acc, d) => acc + d.length, 0) / Math.max(1, tokenizedDocs.length);
  const df = new Map<string, number>();
  for (const doc of tokenizedDocs) {
    for (const uniq of new Set(doc)) df.set(uniq, (df.get(uniq) ?? 0) + 1);
  }

  const scored = chunks.map((chunk, idx) => {
    let bm25Score = scoreBm25Chunk(queryTerms, tokenizedDocs[idx] ?? [], avgLen, df, chunks.length);
    const ftsRankScore = typeof chunk.rank === "number" && chunk.rank > 0 ? chunk.rank : 0;
    const hasPeriodHit = periods.some((p) => chunk.text.toUpperCase().includes(p));
    if (bm25Score > 0 && hasPeriodHit) bm25Score *= 1.15;
    return { idx, chunk, bm25Score, ftsRankScore, hasPeriodHit };
  });
  const bm25Ranks = buildRankMap(scored.map((s) => ({ idx: s.idx, score: s.bm25Score })));
  const ftsRanks = buildRankMap(scored.map((s) => ({ idx: s.idx, score: s.ftsRankScore })));

  return scored
    .filter((s) => s.bm25Score > 0 || s.ftsRankScore > 0)
    .map((s) => {
      const bRank = bm25Ranks.get(s.idx);
      const fRank = ftsRanks.get(s.idx);
      let rrf = (bRank ? 1 / (60 + bRank) : 0) + (fRank ? 1 / (60 + fRank) : 0);
      if (s.hasPeriodHit && rrf > 0) rrf *= 1.08;
      return { chunk: s.chunk, bm25Score: s.bm25Score, rrfScore: rrf };
    })
    .sort((a, b) => b.rrfScore - a.rrfScore || b.bm25Score - a.bm25Score)
    .slice(0, topK)
    .map((s) => ({
      chunk: s.chunk,
      bm25Score: s.bm25Score,
      rrfScore: s.rrfScore,
      deepLinkUrl: buildSecTextFragmentUrl(s.chunk.documentUrl, s.chunk.text),
    }));
}

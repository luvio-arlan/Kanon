import {
  type AskTurn,
  INTAKE_LOCAL_ONLY_MARKER,
  type ResearchNote,
  type SecFilingReaderResponse,
  type SecSnapshot,
  type ThesisDetail,
} from "@kanon/core";
import type { ByokCredentials } from "../../copilot/run-copilot";
import type { ExternalMcpSource } from "../../mcp/external-tools";
import { hybridSearchChunks, type SearchableFilingChunk } from "../../retrieval/hybrid-search";
import { ftsCitation } from "../autonomous/evidence-packets";
import { searchFilingExcerpts } from "../filing-search-tool";
import { contextualAskQuery, isFollowUpQuestion, priorQuestion } from "./ask-context";
import { hypothesisChecklistFact, marginWhatIfFact } from "./local-answer-facts";

export interface AskInput {
  thesis: ThesisDetail;
  secSnapshot: SecSnapshot | null;
  question: string;
  history?: readonly AskTurn[];
  cachedFilings?: readonly SecFilingReaderResponse[];
  warehouseChunks?: readonly SearchableFilingChunk[];
  researchNotes?: readonly ResearchNote[];
  sourceText?: string;
  externalSources?: readonly ExternalMcpSource[];
  byok?: ByokCredentials;
  abortSignal?: AbortSignal;
}

export function collectEvidence(p: AskInput) {
  const query = contextualAskQuery(p.question, p.history);
  const warehouse = hybridSearchChunks({ query, chunks: p.warehouseChunks ?? [], topK: 6 }).map(
    ({ chunk }) => ({ citation: ftsCitation(chunk), text: chunk.text }),
  );
  const extra = searchFilingExcerpts({
    query,
    filings: warehouse.length ? undefined : p.cachedFilings,
    researchNotes: p.researchNotes,
    sourceText: p.sourceText,
    limit: 6,
  });
  return budgetEvidence(Array.from({ length: 6 }, (_, i) => [warehouse[i], extra[i]]).flat());
}

function budgetEvidence(hits: ({ citation: string; text: string } | undefined)[]) {
  const evidence = new Map<string, string>();
  let remaining = 4000;
  for (const hit of hits) {
    if (!hit || remaining < 120 || evidence.size === 6) continue;
    if (
      hit.text.includes(INTAKE_LOCAL_ONLY_MARKER) ||
      hit.citation.includes(INTAKE_LOCAL_ONLY_MARKER)
    )
      continue;
    const snippet = hit.text.replace(/\s+/g, " ").trim().slice(0, Math.min(700, remaining));
    if (!snippet || [...evidence.values()].includes(snippet)) continue;
    let label = hit.citation;
    let n = 1;
    while (evidence.has(label)) label = `${hit.citation} (${++n})`;
    evidence.set(label, snippet);
    remaining -= label.length + snippet.length + 4;
  }
  return evidence;
}

export function questionFacts(p: AskInput) {
  const { thesis, secSnapshot } = p;
  const facts = new Map<string, string>();
  const prior = isFollowUpQuestion(p.question, p.history) ? priorQuestion(p.history) : undefined;
  const whatIf = marginWhatIfFact(p.question, thesis, secSnapshot, prior);
  if (whatIf) facts.set(`${thesis.ticker} 估值情景测算 · FCFF`, whatIf);
  const checklist = hypothesisChecklistFact(contextualAskQuery(p.question, p.history), thesis);
  if (checklist) facts.set(`${thesis.ticker} 核心假设与证伪阈值`, checklist);
  return facts;
}

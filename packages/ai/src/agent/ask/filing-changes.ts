import {
  ASK_EXCERPT_LIMIT,
  type ComparedFiling,
  type FilingChangePair,
  type FilingChangeScope,
  hasLocalOnlyMarker,
  type RedlineChange,
  SecArchiveUrlSchema,
} from "@kanon/core";
import { extractPeriodMentions } from "../../retrieval/query-plan";
import { findComparablePriorFiling } from "../../sec/redline";

type ChangeRequest = FilingChangeScope & {
  additions: boolean;
  removals: boolean;
  unsupported: boolean;
};

function formFilter(query: string) {
  if (/10[- ]?K\s*[/或]\s*(?:10[- ]?)?Q/i.test(query)) return ["10-K", "10-Q"];
  if (/10[- ]?Q|季报|quarterly report/i.test(query)) return ["10-Q"];
  if (/20[- ]?F/i.test(query)) return ["20-F"];
  if (/10[- ]?K/i.test(query)) return ["10-K"];
  if (/年报|annual report/i.test(query)) return ["10-K", "20-F"];
  return undefined;
}

export function filingChangeRequest(query: string): ChangeRequest | null {
  const risk = /风险因素|风险措辞|新增.{0,5}风险|风险段|risk factors?|new risks?/i.test(query);
  const mda = /MD\s*&\s*A|管理层讨论|management.s discussion/i.test(query);
  const additions = /新增|新加|增加了|新出现|\b(?:new|added|additions?)\b/i.test(query);
  const removals = /删除|删掉|移除|删减|删去|\b(?:removed|deleted|removals?)\b/i.test(query);
  if (
    !(risk || mda) ||
    !(
      additions ||
      removals ||
      /变更|变化|改写|变了|对比|修改|改动|更改|changes?|changed|rewritten|redline/i.test(query)
    )
  )
    return null;
  const periods = extractPeriodMentions(query);
  const period = periods[0];
  const forms = formFilter(query);
  return {
    sectionCode: risk ? "risk_factors" : "mda",
    forms,
    fiscalYear: period?.fiscalYear,
    fiscalPeriod: period?.fiscalPeriod ?? undefined,
    additions,
    removals,
    unsupported: (risk && mda) || periods.length > 1 || period?.basis === "CY",
  };
}

function validPair(pair: FilingChangePair, request: ChangeRequest) {
  const { current, previous } = pair;
  if (request.unsupported || pair.status !== "ready" || pair.sectionCode !== request.sectionCode)
    return false;
  if (request.forms && !request.forms.includes(current.form)) return false;
  if (request.fiscalYear && current.fiscalYear !== request.fiscalYear) return false;
  if (request.fiscalPeriod && current.fiscalPeriod !== request.fiscalPeriod) return false;
  if (hasLocalOnlyMarker([current, previous])) return false;
  const filing = (f: ComparedFiling) => ({ ...f, primaryDocUrl: f.documentUrl });
  return Boolean(
    findComparablePriorFiling({
      target: filing(current),
      filings: [filing(previous)],
      section: pair.sectionCode,
    }),
  );
}

function excerpt(change: RedlineChange, op: "ins" | "del") {
  const raw = change.tokens
    .filter((token) => token.op === op)
    .map((token) => token.text.trim())
    .filter(Boolean)
    .join(" … ")
    .replace(/\s+/g, " ");
  if (!raw) return "";
  const rewritten = Boolean(change.currentChunkId && change.previousChunkId);
  const action = op === "del" ? "删去" : "新增";
  return `${rewritten ? "改写中" : ""}${action}「${raw.length > 140 ? `${raw.slice(0, 140)}…` : raw}」`;
}

function excerptsFor(pair: FilingChangePair, request: ChangeRequest) {
  const matches = pair.changes
    .filter((change) => change.section === pair.sectionCode && !hasLocalOnlyMarker(change))
    .map((change) => ({
      added: request.removals && !request.additions ? "" : excerpt(change, "ins"),
      removed: request.additions && !request.removals ? "" : excerpt(change, "del"),
    }))
    .filter((row) => row.added || row.removed)
    .slice(0, 3);
  return {
    added: matches.map((x) => x.added).filter(Boolean),
    removed: matches.map((x) => x.removed).filter(Boolean),
    lines: matches.map((x) => [x.removed, x.added].filter(Boolean).join("，")),
  };
}

function filingEvidence(
  pair: FilingChangePair,
  heading: string,
  added: string[],
  removed: string[],
) {
  const links = new Map<string, string>();
  const evidence = new Map<string, string>();
  function add(doc: ComparedFiling, side: string, items: string[]) {
    const label = `${side} · ${doc.form} · ${doc.filedAt} · ${heading}`;
    const date = doc.periodEnd ? `报告期末 ${doc.periodEnd} · ` : "";
    const text = `${date}SEC ${doc.accession}\n${items.join("\n") || "用于对照同一章节。"}`;
    evidence.set(label, text.slice(0, ASK_EXCERPT_LIMIT));
    const url = SecArchiveUrlSchema.safeParse(doc.documentUrl);
    if (url.success) links.set(label, url.data);
  }
  add(pair.current, "本期", added);
  add(pair.previous, "前期", removed);
  return { evidence, links, localCitations: [...evidence.keys()], comparison: undefined };
}

export function answerFilingChanges(question: string, pair?: FilingChangePair | null) {
  const request = filingChangeRequest(question);
  if (!request) return null;
  const heading = request.sectionCode === "mda" ? "管理层讨论与分析" : "风险因素";
  if (!pair || !validPair(pair, request)) {
    const citation = `${heading} · 对比缺口`;
    const answer = request.unsupported
      ? "缺少与指定范围完全匹配的对比。请指定一个财报期间和一个章节。"
      : `缺少符合条件的两份可比申报文件或${heading}章节比对结果。请先同步 SEC 财报并生成章节对比。单份原文无法证明措辞发生变化。`;
    return {
      answer,
      localCitations: [citation],
      evidence: new Map([[citation, answer]]),
      links: new Map<string, string>(),
      comparison: undefined,
    };
  }
  const { current, previous } = pair;
  const { added, removed, lines } = excerptsFor(pair, request);
  const header = `${heading} · 最近可比的两份文件（已生成对比）：${previous.form}（${previous.filedAt}）→ ${current.form}（${current.filedAt}），按申报日。`;
  const body = lines.length
    ? lines.map((x) => `• ${x}`).join("\n")
    : "未找到匹配的可引用变动，不能据此认定没有变化。";
  const note =
    removed.length && request.sectionCode === "risk_factors"
      ? "披露已删去相关措辞，不能据此认定风险已消失。"
      : "仅反映披露措辞，请结合原文上下文核实。";
  return {
    answer: [header, body, note].join("\n"),
    ...filingEvidence(pair, heading, added, removed),
  };
}

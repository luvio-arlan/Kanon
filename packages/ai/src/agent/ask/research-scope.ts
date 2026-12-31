import { ASK_EXCERPT_LIMIT, INTAKE_LOCAL_ONLY_MARKER } from "@kanon/core";
import { reviewHypotheses } from "../../research-review";
import type { AskInput } from "./ask-evidence";

const FUTURE_TRADE =
  /(?:明年|未来|下(?:一|个)?(?:周|月|季度|季|年)|接下来|将会|会不会|会).{0,16}(?:买|卖|增持|减持|建仓|清仓|持有哪|收购哪)|\b(?:will|would|going to)\b.{0,56}\b(?:buy|sell|acquire|divest|invest in|accumulate)\b/i;
const DISCLOSED = /公告|已披露|承诺|回购计划|协议|announced|disclosed|agreement/i;
const REVIEW =
  /反证|反驳|推翻|核心判断|最脆弱|哪(?:些|条).*假设|印证|反方|假设.*(?:下调|分歧|风险)|counterevidence|refute|falsify/i;
const VALUATION =
  /估值|三情景|目标价|股价|参考价|当前价格|市场价格|现价|赔率|DCF|valuation|(?:stock|share|current|market)\s+price|安全边际|隐含|impli(?:ed|es|cit)|买点/i;
const FORENSICS = /法证|ROIC|SBC|资本回报|财务质量|forensic/i;
const TRANSCRIPT = /电话会|纪要|问答环节|earnings call|transcript/i;

export function holdingsBoundary(question: string) {
  if (!FUTURE_TRADE.test(question) || DISCLOSED.test(question)) return null;
  return {
    citation: "披露范围 · 未来持仓",
    text: "无法预测尚未披露的未来持仓或买卖对象。可对照相邻报告期的持仓披露和公司公告，核对截至各期末的实际变动。历史记录无法确认下一笔交易。",
  };
}

function reference(question: string) {
  const direct = /(?:^|[^a-zA-Z0-9])H([1-9]\d?)(?!\d)/i.exec(question);
  return direct && !/半年|上半|下半|FY\s*\d{2,4}|\d{4}\s*H[12]|half.year/i.test(question)
    ? Number(direct[1])
    : null;
}

export function reviewFacts(p: AskInput) {
  const { question, thesis, secSnapshot } = p;
  const requested = reference(question);
  const facts = new Map<string, string>();
  if (!requested && !REVIEW.test(question)) return facts;
  const rows = reviewHypotheses(thesis, secSnapshot).filter(
    (r) => !requested || r.index + 1 === requested,
  );
  const limit = requested || /最能|一条|仅一|最脆弱/.test(question) ? 1 : 3;
  for (const row of rows.slice(0, limit)) {
    const label = `H${row.index + 1}`;
    const id = `研究档案 · ${thesis.ticker} · ${label}`;
    const packet = `假设 ${label}「${row.hypothesis.title}」。${row.evidence}。${row.next}`;
    if (packet.includes(INTAKE_LOCAL_ONLY_MARKER)) continue;
    const note = row.conflict
      ? "分歧来自档案记录，须核对原文后再判断是否证伪。"
      : "指标与记录仅用于核对，不能单独证明因果。";
    facts.set(id, `${packet.slice(0, ASK_EXCERPT_LIMIT - note.length - 1)}\n${note}`);
  }
  if (!facts.size)
    facts.set(
      `${thesis.ticker} · 研究档案`,
      "没有找到可引用的假设记录。请核对假设编号或补充可观测指标、阈值与来源。",
    );
  return facts;
}

export function researchScope(question: string) {
  const valuation = VALUATION.test(question);
  const forensics = FORENSICS.test(question);
  const gap = TRANSCRIPT.test(question)
    ? "未检索到相关电话会原文。请补充对应季度的纪要，区分管理层陈述与分析师提问。"
    : "缺少与问题匹配的披露或研究记录。请补充期间、指标及原文，再核对结论。";
  return { valuation, forensics, gap };
}

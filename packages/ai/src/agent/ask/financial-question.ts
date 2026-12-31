import {
  type AskTurn,
  COMPARISON_METRICS,
  compareFinancialPeriods,
  type FinancialComparison,
  financialPeriods,
  financialValue,
  parseFinancialPeriod,
  previousFinancialPeriod,
  type SecSnapshot,
} from "@kanon/core";
import { financialSource } from "../../research-review";
import { extractPeriodMentions } from "../../retrieval/query-plan";
import { annualComparison } from "../../verification";
import { comparisonValues, describeComparison } from "../tools/period-comparison";
import { isFollowUpQuestion, priorQuestion } from "./ask-context";

const METRICS =
  /营收|收入|毛利|营业利润|净利|现金流|应收|存货|库存|盈利质量|财报|每股收益|资本开支|\b(?:eps|fcf|ocf|capex|revenue|inventory|receivables|cash flow|net income|gross margin)\b/i;
const OTHER_SCOPE =
  /分部|业务线|地区|区域|数据中心|游戏|海外|境内|大中华|中国区|汽车|网络业务|产品线|服务收入|出口|业务(?:的)?(?:营收|收入)|占比|构成|指引|净利率|利润率|周转|库存天数|调整后|经调整|非[ -]?GAAP|基本每股|有机增|恒定汇率|data cent(?:er|re)|gaming|geographic|segment|guidance|forecast|projection|market share|net margin|adjusted|non[ -]?gaap|basic eps|organic growth|constant currency/i;
const YOY = /同比|上年同期|去年同期|去年同季|yoy|year.over.year/i;
const QOQ = /环比|上季相比|上季度相比|qoq|sequential/i;
const LATEST = /最新|最近|本季|上个季度|本财年|latest|last (?:fiscal )?(?:year|quarter)/i;
const QUARTER = /季度|财季|单季|本季|q[1-4]|quarter|环比|qoq/i;
const UNSUPPORTED = /半年|滚动|累计|前[三九36]|\b(?:ttm|ytd|h[12])\b/i;
const FOLLOW = /^(?:那|改成|换成|再看|还有|and |what about|how about)|呢[？?]?$/i;

export interface FinancialAnswer {
  citation: string;
  text: string;
  comparison?: FinancialComparison;
  values?: string;
  passageId?: string;
}

function mentions(question: string, sec: SecSnapshot | null) {
  const quarters = sec ? financialPeriods(sec, "quarter") : [];
  return extractPeriodMentions(question).map((p) => {
    const q = p.fiscalPeriod !== "FY";
    const basis = p.basis ?? (q ? (quarters.at(-1)?.basis ?? "CY") : "FY");
    return parseFinancialPeriod(`${basis}${p.fiscalYear}${q ? ` ${p.fiscalPeriod}` : ""}`);
  });
}

function relativePeriod(question: string) {
  if (QOQ.test(question)) return "quarter";
  if (YOY.test(question)) return "year";
  return null;
}

function comparisonTarget(question: string, sec: SecSnapshot | null) {
  if (!sec || /q[1-4]|第?[一二三四1-4]季度/i.test(question)) return null;
  if (!LATEST.test(question) && !QUARTER.test(question)) return null;
  return financialPeriods(sec, QUARTER.test(question) ? "quarter" : "annual").at(-1);
}

function resolvePeriods(question: string, sec: SecSnapshot | null, prior: string) {
  const requested = mentions(question, sec);
  const relative = relativePeriod(question);
  const implicit = !requested.length && !LATEST.test(question);
  const periods = implicit ? mentions(prior, sec) : requested;
  if (periods.some((p) => !p) || periods.length > 2) return null;
  const [a, b] = periods.filter((p) => p !== null).sort((x, y) => x.index - y.index);
  if (a && b && (!implicit || !relative)) {
    if (relative && previousFinancialPeriod(b.label, relative) !== a.label) return null;
    return [a.label, b.label];
  }
  return relativePair(question, b ?? a ?? comparisonTarget(question, sec));
}

function relativePair(question: string, to: ReturnType<typeof parseFinancialPeriod> | undefined) {
  if (!to || (QUARTER.test(question) && !to.q)) return null;
  const from = previousFinancialPeriod(to.label, relativePeriod(question) ?? "year");
  return from ? [from, to.label] : null;
}

function gap(sec: SecSnapshot | null, reason: string): FinancialAnswer {
  return {
    citation: `${financialSource(sec)} · 期间核对${sec ? ` · ${sec.fetchedAt}` : ""}`,
    text: `无法比较，${reason}。请指定两个可比财年或两个单季，财季用 FY，自然季度用 CY。`,
  };
}

function fromReport(report: FinancialComparison): FinancialAnswer {
  const citation = `${financialSource(report)} · ${report.from} → ${report.to} · ${report.fetchedAt}`;
  return {
    citation,
    text: describeComparison(report),
    comparison: report,
    values: comparisonValues(report),
  };
}

function wantsSingle(question: string) {
  return (
    !UNSUPPORTED.test(question) &&
    !/指引|预测|预期|分部|占比|费用率|原因|隐含|估值|data center|segment|guidance|forecast/i.test(
      question,
    ) &&
    /是多少|多少[？?]?\s*$|分别是|列出|what was|how much/i.test(question)
  );
}

function singleAnswer(question: string, sec: SecSnapshot | null): FinancialAnswer | null {
  if (!sec || !wantsSingle(question)) return null;
  const [period] = mentions(question, sec);
  if (!period && !LATEST.test(question)) return null;
  const quarter = period?.q ? true : QUARTER.test(question);
  const periods = financialPeriods(sec, quarter ? "quarter" : "annual");
  const row = period ? periods.find((p) => p.label === period.label) : periods.at(-1);
  if (!row) return gap(sec, "缺少指定期间的财务快照");
  const lookup = [
    ["revenue", /营收|收入|revenue/i],
    ["grossMarginPct", /毛利率|gross margin/i],
    ["operatingIncome", /营业利润|operating income/i],
    ["netIncome", /净利|net income/i],
    ["operatingCashFlow", /经营.*现金流|ocf|operating cash flow/i],
    ["freeCashFlow", /自由现金流|fcf|free cash flow/i],
    ["capex", /资本开支|capex/i],
    ["dilutedEps", /每股收益|EPS/i],
    ["accountsReceivable", /应收|receivables/i],
    ["inventory", /库存|存货|inventory/i],
  ] as const;
  const values = lookup
    .filter(([, re]) => re.test(question))
    .map(([key]) => {
      const n = financialValue(row.row, key);
      const unit = key === "grossMarginPct" ? "%" : key === "dilutedEps" ? " USD/股" : " USD";
      return `${COMPARISON_METRICS[key]} ${n == null ? "—（快照缺少该指标）" : n + unit}`;
    });
  if (!values.length) return null;
  const source = quarter ? (sec.quarterlySource ?? sec) : sec;
  const citation = `${financialSource(source)} · ${row.label} · ${source.fetchedAt}`;
  return { citation, text: `${row.label}（${row.end ?? "截止日缺失"}）· ${values.join("，")}。` };
}

function passageComparison(
  question: string,
  from: string,
  to: string,
  excerpts: Map<string, string>,
) {
  for (const [id, text] of excerpts) {
    const result = annualComparison(text, question);
    if (result?.includes(`${from} → ${to} `))
      return { citation: `区间变化 · ${id}`, text: result, passageId: id };
  }
  return null;
}

function needsSpecificDisclosure(question: string, prior: string) {
  return (
    (OTHER_SCOPE.test(question) || (!METRICS.test(question) && OTHER_SCOPE.test(prior))) &&
    (wantsComparison(question, prior) || /多少|列出|what was|how much/i.test(question))
  );
}

function disclosureGap(sec: SecSnapshot | null, hasExcerpt: boolean): FinancialAnswer | null {
  if (hasExcerpt) return null;
  return {
    citation: `${financialSource(sec)} · 指标口径核对`,
    text: "缺少符合提问口径的原文，无法用合并财报快照代替。请提供对应分部、指引或调整项的披露，核对期间与计算定义。",
  };
}

export function financialAnswer(
  question: string,
  sec: SecSnapshot | null,
  history: readonly AskTurn[] | undefined,
  excerpts: Map<string, string>,
): FinancialAnswer | null {
  const prior = previousContext(question, history);
  if (![question, prior].some((s) => METRICS.test(s))) return null;
  if (needsSpecificDisclosure(question, prior)) return disclosureGap(sec, excerpts.size > 0);
  if (!wantsComparison(question, prior)) return singleAnswer(question, sec);
  if (UNSUPPORTED.test(question) || (YOY.test(question) && QOQ.test(question)))
    return gap(sec, "需要分别核对单期口径");
  const [from, to] = resolvePeriods(question, sec, prior) ?? [];
  if (!from || !to) return gap(sec, "期间不明确");
  const report = sec && compareFinancialPeriods(sec, from, to);
  if (report) return fromReport(report);
  return passageComparison(question, from, to, excerpts) ?? missingPair(sec, from, to);
}

function previousContext(question: string, history: readonly AskTurn[] | undefined) {
  const follow = FOLLOW.test(question.trim()) || relativePeriod(question);
  return follow && isFollowUpQuestion(question, history) ? (priorQuestion(history) ?? "") : "";
}

function wantsComparison(question: string, prior: string) {
  const count = extractPeriodMentions(question).length;
  if (relativePeriod(question) || count >= 2) return true;
  if (prior && count === 0 && extractPeriodMentions(prior).length === 2) return true;
  return LATEST.test(question) && /对比|比较|变化|增速|变动|背离|compare|growth/i.test(question);
}

function missingPair(sec: SecSnapshot | null, from: string, to: string) {
  const quarterly = from.includes(" Q");
  const source = quarterly ? sec?.quarterlySource : null;
  const available = sec ? financialPeriods(sec, quarterly ? "quarter" : "annual") : [];
  const missing = [from, to].filter((label) => !available.some((p) => p.label === label));
  const reason = missing.length
    ? `缺少 ${missing.join("、")} 的可比数据`
    : "两期的口径或截止日期不一致";
  return gap(source && sec ? { ...sec, ...source } : sec, reason);
}

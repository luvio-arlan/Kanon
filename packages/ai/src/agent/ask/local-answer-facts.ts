import type { SecSnapshot, ThesisDetail } from "@kanon/core";
import { describeUnsetScenarios, tickerPricePrefix } from "@kanon/core";
import { computeIcExpectations } from "../deterministic-tools";
import { marginWhatIf } from "../tools/model-tools";

const CHECKLIST_INTENT_RE = /核对|核验|证伪|阈值|哪些指标|下季|下一季/;
const METRIC_RE = /毛利率|(?:EBIT\s*|运营|经营|营业)?利润率/gi;
const SHIFT_AMOUNT_RE = /\d+(?:\.\d+)?\s*(?:个百分点|pct|%)/i;
const CLAUSE_SPLIT_RE = /[。？?！!；;]/;
const MARGIN_SHIFT_RE =
  /(毛利率|(?:EBIT\s*|运营|经营|营业)?利润率)[^。？?]{0,16}?(低|下降|下滑|减少|收窄|高|提升|上升|扩张)\s*(\d+(?:\.\d+)?)\s*(?:个百分点|pct|%)/i;

function lastMetric(text: string): string | undefined {
  return [...text.matchAll(METRIC_RE)].at(-1)?.[0];
}

function lastMarginShift(question: string, prior?: string): RegExpExecArray | null {
  const clauses = question.split(CLAUSE_SPLIT_RE).filter((c) => SHIFT_AMOUNT_RE.test(c));
  const clause = clauses.at(-1);
  if (!clause) return null;
  const metric = lastMetric(question) ?? lastMetric(prior ?? "");
  return (
    MARGIN_SHIFT_RE.exec(clause) ?? (metric ? MARGIN_SHIFT_RE.exec(`${metric}${clause}`) : null)
  );
}

export function reverseDcfGrowthLine(thesis: ThesisDetail, sec: SecSnapshot | null): string {
  const { rdcf, rdcfGap, ronic, epsPeriod } = computeIcExpectations(thesis, sec);
  if (!rdcf) return rdcfGap;
  const head = `Reverse-DCF 隐含 EPS 年化增速 ${rdcf.requiredCagrPct}%（${thesis.horizonYears} 年，折现率 15%，终值 ${thesis.valuation.base.peMultiple}×，RONIC ${ronic}%）`;
  const gap = rdcf.expectationsGapPct;
  if (rdcf.historicalCagrPct == null || gap == null) return `${head}；暂缺可比历史 EPS 增速`;
  return `${head}；${epsPeriod ?? "历史区间"} 历史 EPS 年化 ${rdcf.historicalCagrPct}%，历史减隐含 ${gap > 0 ? "+" : ""}${gap} 个百分点（历史差距不代表市场共识或低估）`;
}

export function hypothesisChecklistFact(question: string, thesis: ThesisDetail): string | null {
  if (!CHECKLIST_INTENT_RE.test(question) || thesis.hypotheses.length === 0) return null;
  const rows = thesis.hypotheses
    .slice(0, 5)
    .map(
      (h, i) =>
        `H${i + 1}「${h.title}」核对 ${h.metricLabel || "观测指标未填"} 的证伪阈值 ${h.threshold || "未填"}`,
    );
  return `下季核对清单：${rows.join("；")}。达标只说明指标符合阈值，不证明因果。`;
}

function scaledTargetLine(thesis: ThesisDetail, deltaPct: number): string {
  const unset = describeUnsetScenarios(thesis.valuation);
  if (unset) return `中性情景目标价 ${unset}，不做折算。`;
  const base = thesis.valuation.base.targetPrice;
  const cur = tickerPricePrefix(thesis.ticker);
  const scaled = Math.round(base * (1 + deltaPct / 100) * 10) / 10;
  return `按同比例折算，中性情景目标价 ${cur}${base.toFixed(1)} 约变为 ${cur}${scaled}。`;
}

export function marginWhatIfFact(
  question: string,
  thesis: ThesisDetail,
  sec: SecSnapshot | null,
  prior?: string,
): string | null {
  const match = lastMarginShift(question, prior);
  if (!match) return null;
  const [, metric, direction, rawDelta] = match;
  const down = /低|下降|下滑|减少|收窄/.test(direction ?? "");
  const deltaPts = Number(rawDelta) * (down ? -1 : 1);
  const result = marginWhatIf(thesis, sec, deltaPts);
  if (typeof result === "string") return `${metric}情景测算不可用：${result}`;
  const shift = `${down ? "下降" : "提升"} ${Math.abs(deltaPts)} 个百分点`;
  const transmission =
    metric === "毛利率" ? `假设全额传导至 EBIT 利润率，EBIT 利润率亦${shift}。` : "";
  return `${metric}${shift}的敏感度测算。${transmission}EBIT 利润率（基期 ${result.marginPct}% → ${result.scenarioMarginPct}%），其余 FCFF 默认假设不变，每股价值相对变动 ${result.deltaPct}%。${scaledTargetLine(thesis, result.deltaPct)}这是敏感度测算，不是新的目标价。${metric === "毛利率" ? "这里的基期与情景值均为 EBIT 利润率，需核对费用率能否支持全额传导。" : "需核对经营利润率变化能否持续。"}`;
}

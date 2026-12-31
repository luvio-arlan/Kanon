import {
  analyzeSecQuality,
  calculateImpliedExpectations,
  describeUnsetScenarios,
  formatPct,
  type SecSnapshot,
  type ThesisDetail,
  tickerPricePrefix,
  UNSET_SCENARIO_REASON,
  valuationEps,
} from "@kanon/core";
import { financialSource, reviewHypotheses } from "../research-review";
import {
  type EarningsDigest,
  EarningsDigestSchema,
  type InvestmentMemo,
  InvestmentMemoSchema,
  type RedTeamReport,
  RedTeamReportSchema,
} from "../schemas/copilot";

const SIGNALS = [
  { topic: "管理层展望", pattern: /指引|预计|展望|预期|guidance|outlook|we expect|forecast/i },
  {
    topic: "资本开支",
    pattern: /资本开支|资本支出|扩产|capex|capital expenditures?|capital spending/i,
  },
  {
    topic: "风险与需求",
    pattern: /库存|需求|下调|放缓|inventory|inventories|demand|slowdown|headwind/i,
  },
  { topic: "利润与现金流", pattern: /毛利率|现金流|margin|cash flow/i },
];

function sourceAnchor(line: number) {
  return `粘贴原文 · 第 ${line} 行`;
}

export function verifiedQuotes(quotes: EarningsDigest["quotesWithAnchors"], sourceText?: string) {
  const lines = sourceText?.split(/\r\n?|\n/) ?? [];
  return quotes.flatMap((q) => {
    const summary = q.summary.trim();
    const index = lines.findIndex((line) => line.includes(summary));
    return index < 0 || summary.length < 6
      ? []
      : [{ ...q, summary, sourceAnchor: sourceAnchor(index + 1) }];
  });
}

export function buildGroundedEarningsDigest(
  thesis: ThesisDetail,
  secSnapshot: SecSnapshot | null,
  sourceText?: string,
): EarningsDigest {
  const lines = sourceText?.split(/\r\n?|\n/) ?? [];
  const snippets = SIGNALS.flatMap(({ topic, pattern }) => {
    const index = lines.findIndex((line) => line.trim().length >= 6 && pattern.test(line));
    const line = lines[index]?.trim();
    if (!line) return [];
    const start = Math.max(0, line.search(pattern) - 90);
    return [
      { topic, summary: line.slice(start, start + 280), sourceAnchor: sourceAnchor(index + 1) },
    ];
  });
  const guidance = snippets.find((q) => q.topic === "管理层展望");
  const capex = snippets.find((q) => q.topic === "资本开支");
  const latest = secSnapshot?.annuals.at(-1);
  const fact = secSnapshot?.facts[0];
  const historical = fact
    ? `${financialSource(secSnapshot)}历史记录（非指引）：${fact.label} ${fact.valueFormatted}（${fact.period}）。`
    : "";
  return EarningsDigestSchema.parse({
    ticker: thesis.ticker,
    quarterLabel: sourceText?.trim() ? "粘贴原文" : "待补原文",
    guidanceSummary: guidance
      ? `展望相关摘录（${guidance.sourceAnchor}）：${guidance.summary}`
      : `未定位到明确指引，请核对管理层展望及适用期间。${historical}`,
    capexSignals: [
      capex
        ? `${capex.sourceAnchor}：${capex.summary}`
        : latest?.capex != null
          ? `历史实绩（非指引）：${latest.fiscalYear} 资本开支 USD ${latest.capex.toLocaleString("en-US")}。`
          : "待核对资本开支计划及执行期间。",
    ],
    toneShifts: ["未做跨期比对。请对照上期同一指标的承诺与本期实绩。"],
    quotesWithAnchors: snippets.filter(
      (q, i) => snippets.findIndex((s) => s.summary === q.summary) === i,
    ),
  });
}

function scenarioChallenge(thesis: ThesisDetail): RedTeamReport["challenges"][number] {
  const base = { id: "rt-2", severity: "high" as const };
  if (describeUnsetScenarios(thesis.valuation)) {
    return {
      ...base,
      question: `${UNSET_SCENARIO_REASON}。悲观、中性、乐观三种情景分别由哪项经营假设决定？`,
      falsificationPath:
        "先分别写下三种情景的 EPS 与估值倍数，再逐项调整经营输入，找出对结论影响最大的假设。",
      sourceAnchor: `${thesis.ticker} · 三情景估值（${UNSET_SCENARIO_REASON}）`,
    };
  }
  const { base: neutral, bear } = thesis.valuation;
  const cur = tickerPricePrefix(thesis.ticker);
  return {
    ...base,
    question: `${thesis.horizonYears} 年中性情景 ${cur}${neutral.targetPrice} 对哪项经营假设最敏感？`,
    falsificationPath: `只调整受影响的经营输入，保持其他假设不变，再单独调整估值倍数。若结果低于悲观情景 ${cur}${bear.targetPrice}，复核下行情景边界。`,
    sourceAnchor: `${thesis.ticker} · 三情景估值（假设）`,
  };
}

function scenarioVerdict(thesis: ThesisDetail, marginOfSafetyPct: number | null): string {
  const { bear, base, bull } = thesis.valuation;
  const cur = tickerPricePrefix(thesis.ticker);
  const unset = describeUnsetScenarios(thesis.valuation);
  if (unset) return `参考价 ${cur}${thesis.currentPrice}。三情景目标价、年化与安全边际：${unset}。`;
  return `参考价 ${cur}${thesis.currentPrice}，悲观 / 中性 / 乐观情景 ${cur}${bear.targetPrice} / ${cur}${base.targetPrice} / ${cur}${bull.targetPrice}。中性年化 ${base.cagrPct}%，相对中性安全边际 ${formatPct(marginOfSafetyPct)}。`;
}

export function buildGroundedRedTeam(
  thesis: ThesisDetail,
  secSnapshot: SecSnapshot | null,
): RedTeamReport {
  const [focus, other] = reviewHypotheses(thesis, secSnapshot);
  if (!focus) throw new Error("Missing research hypothesis");
  const { hypothesis: h, conflict, index } = focus;
  return RedTeamReportSchema.parse({
    ticker: thesis.ticker,
    thesisSummary: `待检验的核心论点：${thesis.convictionSummary}`,
    challenges: [
      {
        id: "rt-1",
        severity: "critical",
        question: `「${h.title}」是否仍成立？${focus.evidence}`,
        falsificationPath: `${focus.next} 若同口径实绩不满足原假设，重估中性情景。`,
        sourceAnchor: conflict
          ? `${conflict.peerCompany} · ${conflict.sourceAnchor}`
          : `研究档案 · H${index + 1}`,
      },
      scenarioChallenge(thesis),
      {
        id: "rt-3",
        severity: "moderate",
        question: other
          ? `「${other.hypothesis.title}」有独立证据，还是与主假设依赖同一信源？`
          : "当前判断是否依赖单一信源？",
        falsificationPath: other?.next ?? "找到独立的一手披露，再对照本期实绩。",
        sourceAnchor: other ? `研究档案 · H${other.index + 1}` : "研究档案",
      },
    ],
  });
}

export function buildGroundedInvestmentMemo(
  thesis: ThesisDetail,
  secSnapshot: SecSnapshot | null,
): InvestmentMemo {
  const quality = analyzeSecQuality(secSnapshot?.annuals ?? []);
  const expectations = calculateImpliedExpectations({
    summary: thesis.valuation,
    trailingEps: valuationEps(thesis.ticker, secSnapshot).value,
  });
  const rows = reviewHypotheses(thesis, secSnapshot);
  const rule = thesis.disciplineEntries[0]?.exitRule.trim();
  return InvestmentMemoSchema.parse({
    ticker: thesis.ticker,
    headline: `${thesis.companyName}（${thesis.ticker}）· ${thesis.horizonYears} 年情景 · 一页纸投研备忘录`,
    verdictSummary: scenarioVerdict(thesis, expectations.marginOfSafetyPct),
    moatAndQuality:
      `研究者判断（待检验）：${thesis.convictionSummary} ${thesis.businessFilter.notes}`.trim(),
    keyEvidence: [
      quality
        ? `${financialSource(secSnapshot)} · ${quality.latestFiscalYear} 毛利率 ${quality.latestGrossMarginPct ?? "—"}%，资本开支强度 ${quality.capexIntensityPct ?? "—"}%。`
        : "尚缺年度财报，无法核验盈利质量。",
      ...rows.slice(0, 4).map((r) => `H${r.index + 1} ${r.hypothesis.title}：${r.evidence}`),
    ],
    nextQuarterChecklist: rows.slice(0, 4).map((r) => r.next),
    exitDiscipline: rule
      ? `已记录的离场条件：${rule}`
      : "尚未记录离场条件。请写明哪项实绩会推翻原判断。",
  });
}

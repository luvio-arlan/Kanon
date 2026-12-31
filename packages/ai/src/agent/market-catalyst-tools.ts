import {
  calculateImpliedExpectations,
  describeMissingMargin,
  effectiveQuoteBasis,
  formatFixedOrMissing,
  formatPct,
  isoPricePrefix,
  type MarketQuoteSnapshot,
  resolveQuoteTimes,
  resolveUsableQuote,
  roundTo,
  type SecSnapshot,
  type ThesisDetail,
  tickerPricePrefix,
} from "@kanon/core";
import { reviewHypotheses } from "../research-review";
import type { ResearchToolOutput } from "./types";

function sessionPriceNote(quote: MarketQuoteSnapshot) {
  const { label, baseLabel, changePct } = effectiveQuoteBasis(quote);
  const change =
    changePct === null
      ? "涨跌幅缺失"
      : `较${baseLabel} ${formatPct(changePct, 2, { signed: true })}`;
  return `${label} ${isoPricePrefix(quote.currency)}${quote.effectivePrice.toFixed(2)}（${change}）`;
}
function quoteStamp(quote: MarketQuoteSnapshot) {
  const { quoteAsOf, retrievedAt } = resolveQuoteTimes(quote);
  if (!quoteAsOf) return retrievedAt ? `抓取 ${retrievedAt}` : "报价时间缺失";
  return `报价 ${quoteAsOf}${retrievedAt ? ` · 抓取 ${retrievedAt}` : ""}`;
}

export function runLiveMarketRegimeTool(
  thesis: ThesisDetail,
  rawQuote: MarketQuoteSnapshot | null | undefined,
): ResearchToolOutput {
  const exp = calculateImpliedExpectations({ summary: thesis.valuation });
  const hurdle15 = exp.hurdleEntry15;
  const cur = tickerPricePrefix(thesis.ticker);
  if (hurdle15 === null) {
    return {
      finding: `15% 安全买点无法计算：${describeMissingMargin(thesis.valuation)}。`,
      citation: `${thesis.ticker} 档案估值锚点`,
    };
  }
  const quote = resolveUsableQuote(thesis.ticker, rawQuote);
  if (!quote) {
    return {
      finding: `当前基于档案参考价 ${cur}${thesis.currentPrice.toFixed(2)} 核算（距 15% 安全买点 ${formatFixedOrMissing(hurdle15, 1, cur)} 偏离 ${roundTo(((thesis.currentPrice - hurdle15) / hurdle15) * 100, 1)}%），未取得匹配的行情快照。`,
      citation: `${thesis.ticker} 档案估值锚点`,
    };
  }
  const live = quote.effectivePrice;
  const dist15Pct = roundTo(((live - hurdle15) / hurdle15) * 100, 1);
  const extNote = sessionPriceNote(quote);
  const range52 =
    quote.fiftyTwoWeekPositionPct !== null
      ? `，处于 52 周区间 ${quote.fiftyTwoWeekPositionPct.toFixed(0)}% 分位`
      : "";
  const zoneCue =
    live <= hurdle15
      ? "已落入 15% 年化安全买点带内"
      : `高于 15% 安全买点 ${dist15Pct > 0 ? `+${dist15Pct}` : dist15Pct}%`;

  return {
    finding: `行情快照（${quote.source.toUpperCase()}）${extNote}${range52}；相对 15% 买点 ${cur}${hurdle15.toFixed(1)}，${zoneCue}。`,
    citation: `${quote.source.toUpperCase()} · ${thesis.ticker} · ${quoteStamp(quote)}`,
  };
}

export function runCatalystValueTrapTool(
  thesis: ThesisDetail,
  sec: SecSnapshot | null,
): ResearchToolOutput {
  const upcoming = thesis.catalysts.filter((c) => c.status === "upcoming");
  const highImpact = upcoming.filter((c) => c.impact === "high");
  const citation = `${thesis.ticker} 催化剂日程台账（共 ${thesis.catalysts.length} 项）`;
  if (upcoming.length === 0) {
    const h0 = reviewHypotheses(thesis, sec)[0]?.hypothesis;
    return {
      finding: "未记录待验证事件。下一份披露中，哪项变化会改变估值假设？",
      citation,
      proposal: {
        id: "prop-catalyst-draft",
        target: "catalyst_draft",
        title: `增补下一季财报关键重估催化剂（${thesis.ticker}）`,
        beforePreview: "当前待验证催化剂 0 项",
        content: `下一季财报电话会核验「${h0?.title ?? thesis.convictionSummary}」是否突破红线（${h0?.threshold ?? "核心指标"}），驱动市场预期修正。`,
        rationale: "事先确定核验时间与判据，避免事后移动阈值。",
        citation,
        meta: {
          catalystCategory: "earnings",
          catalystDateLabel: "下一季财报",
          catalystMetric: h0?.metricLabel ?? "核心营收与毛利率指引",
        },
      },
    };
  }

  const next = highImpact[0] ?? upcoming[0];
  return {
    finding: `已追踪 ${upcoming.length} 项待验证催化剂（高影响 ${highImpact.length} 项）；优先核验「${next?.dateLabel} · ${next?.title}」，验证口径：${next?.verificationMetric}。`,
    citation,
  };
}

function buildDivergentPeerProposal(
  thesis: ThesisDetail,
  divergent: ThesisDetail["crossChecks"][number],
): ResearchToolOutput {
  const targetIdx = thesis.hypotheses.findIndex((h) => h.id === divergent.hypothesisId);
  const target = thesis.hypotheses[targetIdx];
  return {
    finding: `检测到与「${divergent.peerCompany}」在「${divergent.topic}」存在口径分歧：${divergent.takeaway}`,
    citation: `产业链分歧 · ${divergent.peerCompany} (${divergent.sourceAnchor})`,
    proposal:
      target && target.status !== "warning" && target.status !== "invalidated"
        ? {
            id: "prop-hyp-warning",
            target: "hypothesis_update",
            title: `将「${target.title}」标记为预警并追加分歧证据`,
            beforePreview: `[${target.status}] ${target.note}`,
            content: `${target.note} [产业链分歧核验：${divergent.peerCompany} 在 ${divergent.topic} 提示「${divergent.takeaway}」，需下季重点复核]`,
            rationale: "先核对披露期间与统计口径，分歧本身不等于假设已被证伪。",
            citation: `${divergent.peerCompany} · ${divergent.sourceAnchor}`,
            meta: {
              hypothesisId: target.id,
              expectedHypothesis: target,
              hypothesisIndex: targetIdx,
              hypothesisStatus: "warning",
            },
          }
        : undefined,
  };
}

export function runSupplyChainPeerTool({ thesis }: { thesis: ThesisDetail }): ResearchToolOutput {
  const conflicts = thesis.crossChecks.filter((c) => c.alignment === "divergent");
  const divergent =
    conflicts.find((c) =>
      thesis.hypotheses.some(
        (h) => h.id === c.hypothesisId && h.status !== "warning" && h.status !== "invalidated",
      ),
    ) ?? conflicts[0];
  if (divergent) return buildDivergentPeerProposal(thesis, divergent);
  const citation = `${thesis.ticker} Step 3 上下游产业链互证台账`;
  const pending = thesis.crossChecks.filter((c) => c.alignment === "pending").length;
  if (pending)
    return {
      finding: `${pending} 条待核验，${thesis.crossChecks.length - pending} 条口径一致。先补齐独立出处与披露期间。`,
      citation,
    };
  if (thesis.crossChecks.length < 2) {
    return {
      finding: `当前仅有 ${thesis.crossChecks.length} 条产业链互证记录，样本偏少，存在单一信源偏误风险。`,
      citation,
      proposal: {
        id: "prop-crosscheck-draft",
        target: "cross_check_draft",
        title: "增补关键上游/客户口径交叉验证条目",
        beforePreview: `当前共 ${thesis.crossChecks.length} 条产业链互证`,
        content: `核查 ${thesis.companyName} 核心上游供应商或头部云客户最新季报 CapEx 与库存指引，对照管理层在电话会中的需求表态。`,
        rationale: "增加独立信源，避免将同一披露的多次转述当成多份证据。",
        citation,
        meta: {
          peerCompany: "核心上下游伙伴（待填）",
          peerRole: "upstream",
          topic: "CapEx 与需求能见度",
        },
      },
    };
  }
  return {
    finding: `${thesis.crossChecks.length} 条记录标为一致。需排除重复引用同一信源的情况。`,
    citation,
  };
}

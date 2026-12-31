import {
  analyzeSecForensics,
  analyzeSecQuality,
  calculateResearchReadiness,
  describeUnsetScenarios,
  formatFixedOrMissing,
  formatPct,
  type ThesisDetail,
  tickerPricePrefix,
  UNSET_SCENARIO_REASON,
} from "@kanon/core";
import { z } from "zod";
import { financialSource, reviewHypotheses } from "../../research-review";
import { computeIcExpectations } from "../deterministic-tools";
import { runPortfolioDisciplineTool, runQuarterlyDriftTool } from "../drift-audit-tool";
import { runFilingExcerptsTool } from "../filing-search-tool";
import {
  runCatalystValueTrapTool,
  runLiveMarketRegimeTool,
  runSupplyChainPeerTool,
} from "../market-catalyst-tools";
import type { AgentProposal, ResearchToolOutput } from "../types";
import { defineResearchTool, type ResearchContext } from "./research-tool";

function buildForensicProposal(
  thesis: ThesisDetail,
  quality: NonNullable<ReturnType<typeof analyzeSecQuality>>,
  forensics: NonNullable<ReturnType<typeof analyzeSecForensics>>,
  citation: string,
): AgentProposal | undefined {
  const topFlag = forensics.redFlags[0];
  const highCapex = (quality.capexIntensityPct ?? 0) >= 22;
  if (!topFlag && !highCapex) return undefined;
  const title = topFlag ? `针对「${topFlag.label}」增补离场条件` : "增补高资本开支现金流风控条件";
  const content = `${quality.latestFiscalYear} ${topFlag?.label ?? `CapEx 强度 ${quality.capexIntensityPct}%`}：下期核对经营现金流、资本开支与净利润。若现金流持续背离利润，拆分营运资本占用与扩产影响，再复核离场条件。`;
  return {
    id: "prop-sec-forensic-exit",
    target: "exit_rule",
    title,
    beforePreview: thesis.disciplineEntries[0]?.exitRule || "（当前暂无已签署离场条件）",
    content,
    rationale: topFlag?.detail ?? "重资本扩产周期中，毛利率与 FCF 同步失守往往领先盈利下修。",
    citation,
  };
}

function runForensicsTool({ thesis, secSnapshot }: ResearchContext): ResearchToolOutput {
  const annuals = secSnapshot?.annuals ?? [];
  const quality = analyzeSecQuality(annuals);
  const forensics = analyzeSecForensics(annuals, secSnapshot?.quarterlies ?? []);
  if (!quality || !forensics) {
    return {
      finding: `尚未同步 ${thesis.ticker} 的多年度 SEC 10-K 财务数据，建议先在 Step 3 同步 XBRL 事实。`,
      citation: `SEC EDGAR · ${thesis.ticker}（待拉取）`,
    };
  }
  const missing = forensics.unavailableChecks.length
    ? `数据不足，无法核验${forensics.unavailableChecks.join("、")}。`
    : "";
  const flagSummary =
    forensics.redFlags.length > 0
      ? `触发 ${forensics.redFlags.length} 项法证提醒（${forensics.redFlags.map((f) => f.label).join("、")}）。`
      : "已核对项目未触发提醒。";
  const citation = `${financialSource(secSnapshot)} · ${thesis.ticker} · ${quality.latestFiscalYear} · ${secSnapshot?.fetchedAt.slice(0, 10) ?? "日期缺失"}`;
  const finding = `${quality.yearsCovered}年画像「${quality.qualityLabel}」· 法证 ${forensics.forensicScore}分(${forensics.forensicGradeLabel})：ROIC ${formatPct(forensics.roicPct)}，ROIIC ${formatPct(forensics.roiicPct)}，Rule of 40 ${forensics.ruleOf40Score ?? "—"}，Sloan 应计 ${formatPct(forensics.sloanAccrualPct)}，SBC/OCF ${formatPct(forensics.sbcPctOfOcf)}。${flagSummary}${missing}`;
  return {
    finding,
    citation,
    proposal: buildForensicProposal(thesis, quality, forensics, citation),
  };
}

function bearCaseProposal(thesis: ThesisDetail, focusTitle: string): string {
  const revalue = `若「${focusTitle}」失效，分别重估盈利与估值倍数`;
  if (describeUnsetScenarios(thesis.valuation)) {
    return `${revalue}，据此写出悲观情景（${UNSET_SCENARIO_REASON}）。`;
  }
  const bear = `${tickerPricePrefix(thesis.ticker)}${thesis.valuation.bear.targetPrice.toFixed(1)}`;
  return `${revalue}，检查悲观情景 ${bear} 是否仍高估现金流。`;
}

function runReverseDcfTool({ thesis, secSnapshot }: ResearchContext): ResearchToolOutput {
  const { exp, rdcf, rdcfGap, epsPeriod, ronic } = computeIcExpectations(thesis, secSnapshot);
  const gap = rdcf?.expectationsGapPct;
  const gapText =
    gap != null
      ? `（${epsPeriod} EPS 年化 ${rdcf?.historicalCagrPct}%，历史减隐含 ${gap > 0 ? "+" : ""}${gap} 个百分点）`
      : "";
  const growth = rdcf
    ? `反向 DCF（${thesis.horizonYears} 年，折现率 15%，终值 ${thesis.valuation.base.peMultiple}×，RONIC ${ronic}%）隐含 EPS 年化增速 ${rdcf.requiredCagrPct}%${gapText}`
    : rdcfGap;
  const finding = `相对中性安全边际 ${formatPct(exp.marginOfSafetyPct)}，15% 买点 ${formatFixedOrMissing(exp.hurdleEntry15, 1, tickerPricePrefix(thesis.ticker))}；${growth}。`;
  const citation = `${thesis.ticker} Reverse-DCF & ${thesis.horizonYears}Y 三情景锚点`;
  const h0Title = reviewHypotheses(thesis, secSnapshot)[0]?.hypothesis.title ?? "核心增长假设";
  const proposal: AgentProposal | undefined = !thesis.businessFilter.preMortem.trim()
    ? {
        id: "prop-premortem",
        target: "pre_mortem",
        title: "复核悲观情景的经营前提",
        beforePreview: "（当前未填写逆向压力推演）",
        content: bearCaseProposal(thesis, h0Title),
        rationale: "把经营假设失效与估值收缩分开检验。",
        citation,
      }
    : undefined;
  return { finding, citation, proposal };
}

function runHypothesisAuditTool({ thesis, secSnapshot }: ResearchContext): ResearchToolOutput {
  const readiness = calculateResearchReadiness(thesis);
  const warnings = thesis.hypotheses.filter((h) => h.status === "warning");
  const divergent = thesis.crossChecks.filter((c) => c.alignment === "divergent");
  const missingVariant = !thesis.businessFilter.variantPerception.trim();
  const focus = reviewHypotheses(thesis, secSnapshot)[0];
  const targetHyp = focus?.hypothesis;
  const citation = `${thesis.ticker} ${thesis.hypotheses.length} 条核心假设 & ${thesis.crossChecks.length} 条产业链互证`;
  const finding = `研究成熟度 ${readiness.completedCount}/5（${readiness.scorePct}%）；存在 ${warnings.length} 条预警假设、${divergent.length} 条产业链分歧${missingVariant ? "，尚缺明确预期差陈述" : "，已建立预期差框架"}。${focus ? `优先复核 H${focus.index + 1}：${focus.evidence}。` : ""}`;

  const proposal: AgentProposal = missingVariant
    ? {
        id: "prop-variant",
        target: "variant_perception",
        title: "凝练买方核心预期差（Variant Perception）",
        beforePreview: "（当前未填写预期差）",
        content: `待验证：市场对「${targetHyp?.title ?? thesis.convictionSummary}」的隐含要求与我的阈值有何不同？还需核对同期间、同口径的预期来源。`,
        rationale: "没有可比预期时，不能断言市场低估。",
        citation,
      }
    : {
        id: "prop-debate",
        target: "key_debate",
        title: "复核关键假设与相反证据",
        beforePreview: thesis.businessFilter.keyDebate.trim() || "（当前未填写核心争论）",
        content: `核心多空分歧集中在「${targetHyp?.title ?? "核心前提"}」能否守住 ${targetHyp?.threshold ?? "关键红线"}，建议下一季财报优先核验 ${targetHyp?.metricLabel ?? "核心指标"}。`,
        rationale: "先区分披露口径差异与经营变化。",
        citation,
      };
  return { finding, citation, proposal };
}

const noInput = z.object({});

export const PIPELINE_TOOLS = [
  defineResearchTool({
    pipeline: true,
    input: noInput,
    name: "inspect_sec_forensics",
    label: "核验 SEC 法证评分、ROIC/ROIIC 与 SBC 稀释风险",
    description: "Run deterministic SEC forensic accounting & SBC/working-capital red-flag checks.",
    run: runForensicsTool,
  }),
  defineResearchTool({
    pipeline: true,
    input: noInput,
    name: "stress_test_reverse_dcf",
    label: "运行反向折现现金流（Reverse-DCF）与安全买点压力测试",
    description: "Run Reverse-DCF implied growth solver and 15%/20% hurdle entry analysis.",
    run: runReverseDcfTool,
  }),
  defineResearchTool({
    pipeline: true,
    input: noInput,
    name: "audit_thesis_blindspots",
    label: "审计假设成熟度、核心预期差与盲区",
    description: "Audit falsifiability and buy-side variant perception scaffolding.",
    run: runHypothesisAuditTool,
  }),
  defineResearchTool({
    pipeline: true,
    input: noInput,
    name: "audit_supply_chain_peers",
    label: "交叉审计上下游产业链口径分歧",
    description: "Scan cross-check alignments and flag peer divergence against hypotheses.",
    run: runSupplyChainPeerTool,
  }),
  defineResearchTool({
    pipeline: true,
    input: noInput,
    name: "check_portfolio_discipline",
    label: "复核仓位上限与零杠杆交易纪律覆盖",
    description: "Verify position weight vs cap and zero-leverage discipline coverage.",
    run: (ctx) => runPortfolioDisciplineTool(ctx.thesis),
  }),
  defineResearchTool({
    pipeline: true,
    input: noInput,
    name: "audit_quarterly_drift",
    label: "扫描季度财报复盘与估值锚点漂移轨迹",
    description: "Audit quarterly hypothesis verdicts and cross-quarter target price drift.",
    run: (ctx) =>
      runQuarterlyDriftTool({
        thesis: ctx.thesis,
        reviews: ctx.reviews ?? [],
        revisions: ctx.revisions ?? [],
      }),
  }),
  defineResearchTool({
    pipeline: true,
    input: noInput,
    name: "analyze_live_market_regime",
    label: "对照实时盘前/盘后报价与 52 周分位校准买点",
    description: "Compare live extended-hours price and 52W percentile against 15% buy hurdle.",
    run: (ctx) => runLiveMarketRegimeTool(ctx.thesis, ctx.marketQuote),
  }),
  defineResearchTool({
    pipeline: true,
    input: noInput,
    name: "audit_catalyst_and_value_trap",
    label: "审计催化剂日程与价值陷阱核查",
    description:
      "Check upcoming hard/soft catalysts to prevent value traps without rerating events.",
    run: (ctx) => runCatalystValueTrapTool(ctx.thesis, ctx.secSnapshot),
  }),
  defineResearchTool({
    pipeline: true,
    input: noInput,
    name: "search_sec_filing_excerpts",
    label: "BM25 检索 10-K/10-Q 与电话会一阶原文证据",
    description:
      "Retrieve grounded paragraphs from cached SEC filings and call transcripts matching core hypotheses.",
    run: runFilingExcerptsTool,
  }),
];

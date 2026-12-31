import { tickerPricePrefix } from "../math/display/price-prefix";
import { calculateImpliedExpectations } from "../math/implied-expectations";
import { calculateResearchReadiness } from "../math/research-readiness";
import { analyzeSecQuality, valuationEps } from "../math/sec-analytics";
import type { ThesisDetail } from "../schemas/research";
import { formatGoogleDocHtml, type ThesisExportExtras } from "./formatters-html";
import { formatMarkdownExtras } from "./formatters-sections";
import {
  formatExpectationsSection,
  formatScenarioSection,
  formatValuationCsvCells,
} from "./formatters-valuation";

export { formatGoogleDocHtml, type ThesisExportExtras };

function escapeCsvCell(value: string | number): string {
  const raw = String(value);
  const trimmedStart = raw.replace(/^[\s\t\r]+/, "");
  const isStrictNumber = /^-?\d+(?:\.\d+)?$/.test(trimmedStart);
  const formulaRisk =
    typeof value === "string" &&
    !isStrictNumber &&
    (/^[=+\-@\t\r]/.test(raw) || /^[=+\-@]/.test(trimmedStart));
  const safe = formulaRisk ? `'${raw}` : raw;
  if (/[",\n\r]/.test(safe)) {
    return `"${safe.replaceAll('"', '""')}"`;
  }
  return safe;
}

function formatResearchBullets(thesis: ThesisDetail) {
  const hypothesisLines = thesis.hypotheses
    .map(
      (h, idx) =>
        `${idx + 1}. **[${h.status.toUpperCase()}] ${h.title}** — 指标：${h.metricLabel}（红线：${h.threshold}）\n   - 佐证：${h.note}`,
    )
    .join("\n");
  const crossCheckLines =
    thesis.crossChecks.length === 0
      ? "- 暂未记录上下游交叉印证。"
      : thesis.crossChecks
          .map(
            (cc) =>
              `- **${cc.peerCompany}**（${cc.topic} · ${cc.sourceAnchor}）：${cc.statement} → 结论：${cc.takeaway}`,
          )
          .join("\n");
  return { hypothesisLines, crossCheckLines };
}

function formatVariantSection(thesis: ThesisDetail): string[] {
  const f = thesis.businessFilter;
  const rows = [
    f.consensusView ? `- **市场一致预期**：${f.consensusView}` : "",
    f.variantPerception ? `- **我的核心预期差**：${f.variantPerception}` : "",
    f.keyDebate ? `- **未来 18 个月核心分歧**：${f.keyDebate}` : "",
    f.preMortem ? `- **逆向压力推演**：${f.preMortem}` : "",
  ].filter(Boolean);
  return rows.length > 0 ? ["", "### 买方预期差与逆向推演", ...rows] : [];
}

const DATA_SOURCE_FOOTNOTES = [
  "---",
  "#### 数据来源与授权说明",
  "- 财务与公告事实：SEC EDGAR（`public_reference`）",
  "- 参考汇率：ECB 欧洲央行日度参考汇率（`public_reference`）",
  "- 市场行情参考：未配置商业行情源时默认使用 Yahoo Finance（`unofficial`，仅供个人投研参考；投委会正式材料请核对商业授权源）",
  "",
  "*由 KANON 卡农生成 · 研究，有自己的节奏。*",
] as const;

export function formatThesisMarkdown(thesis: ThesisDetail, extras?: ThesisExportExtras): string {
  const readiness = calculateResearchReadiness(thesis);
  const { hypothesisLines, crossCheckLines } = formatResearchBullets(thesis);
  const cur = tickerPricePrefix(thesis.ticker);

  return [
    `# ${thesis.indexLabel} · ${thesis.companyName} (${thesis.ticker}) — KANON 深度研究档案`,
    "",
    `> 赛道：${thesis.sectorTag} | 当前参考价：${cur}${thesis.currentPrice.toFixed(2)} | 研究成熟度：${readiness.completedCount}/5 (${readiness.scorePct}%) | 最近复盘：${thesis.lastReviewedAt}`,
    "",
    "## 一、核心投资论点",
    thesis.convictionSummary,
    ...formatVariantSection(thesis),
    "",
    `## 二、可证伪核心假设（${thesis.hypotheses.length} 条）`,
    hypothesisLines,
    "",
    "## 三、一阶资料与产业链交叉印证",
    crossCheckLines,
    "",
    ...formatScenarioSection(thesis),
    "",
    ...formatExpectationsSection(thesis, extras),
    ...formatMarkdownExtras(thesis, extras),
    "",
    ...DATA_SOURCE_FOOTNOTES,
  ].join("\n");
}

export function formatThesisArchiveJson(thesis: ThesisDetail, extras?: ThesisExportExtras): string {
  const secQuality = analyzeSecQuality(extras?.secSnapshot?.annuals ?? []);
  const expectations = calculateImpliedExpectations({
    summary: thesis.valuation,
    trailingEps: valuationEps(thesis.ticker, extras?.secSnapshot).value,
  });
  return JSON.stringify(
    {
      schemaVersion: "kanon-archive/v3",
      exportedAt: new Date().toISOString(),
      thesis,
      readiness: calculateResearchReadiness(thesis),
      expectations,
      secQuality,
      secSnapshot: extras?.secSnapshot ?? null,
      revisions: extras?.revisions ?? [],
      quarterlyReviews: extras?.quarterlyReviews ?? [],
      copilotOutputs: extras?.copilotOutputs ?? [],
      agentRuns: extras?.agentRuns ?? [],
      researchNotes: extras?.researchNotes ?? [],
    },
    null,
    2,
  );
}

const PORTFOLIO_CSV_HEADER = [
  "编号",
  "代码",
  "公司名称",
  "赛道",
  "状态",
  "仓位角色",
  "当前权重(%)",
  "单票上限(%)",
  "持仓成本",
  "参考浮盈(%)",
  "当前参考价",
  "悲观目标",
  "中性目标",
  "乐观目标",
  "中性空间(%)",
  "安全边际(%)",
  "15%买点",
  "年化CAGR(%)",
  "赔率比",
  "已验证假设",
  "待验证催化剂",
  "最近复盘",
  "买入快照哈希",
];

function formatPortfolioCsvRow(
  t: ThesisDetail,
  snapshotHashByThesisId?: ReadonlyMap<string, string>,
): string {
  const validated = t.hypotheses.filter((h) => h.status === "validated").length;
  const costGainPct =
    t.avgCostBasis && t.avgCostBasis > 0
      ? (((t.currentPrice - t.avgCostBasis) / t.avgCostBasis) * 100).toFixed(1)
      : "";
  const upcomingCatalysts = t.catalysts.filter((c) => c.status === "upcoming").length;
  return [
    t.indexLabel,
    t.ticker,
    t.companyName,
    t.sectorTag,
    t.status === "active" ? "跟踪中" : "已否决归档",
    t.portfolioRole,
    t.currentWeightPct.toFixed(1),
    t.targetMaxWeightPct.toFixed(1),
    t.avgCostBasis ? t.avgCostBasis.toFixed(2) : "",
    costGainPct,
    t.currentPrice.toFixed(2),
    ...formatValuationCsvCells(t),
    `${validated}/${t.hypotheses.length}`,
    upcomingCatalysts,
    t.lastReviewedAt,
    snapshotHashByThesisId?.get(t.id) ?? "",
  ]
    .map(escapeCsvCell)
    .join(",");
}

export function formatPortfolioCsv(
  theses: readonly ThesisDetail[],
  snapshotHashByThesisId?: ReadonlyMap<string, string>,
): string {
  const rows = theses.map((t) => formatPortfolioCsvRow(t, snapshotHashByThesisId));
  return `\uFEFF${[PORTFOLIO_CSV_HEADER.map(escapeCsvCell).join(","), ...rows].join("\n")}`;
}

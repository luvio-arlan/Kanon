import { resolveThesisCurrency } from "../contracts/intel/primitives";
import { formatFixedOrMissing, formatPct, formatSummaryOdds } from "../math/display/display-format";
import { isoPricePrefix } from "../math/display/price-prefix";
import { describeUnsetScenarios } from "../math/display/scenario-report";
import { calculateImpliedExpectations, describeMissingMargin } from "../math/implied-expectations";
import { analyzeSecQuality } from "../math/sec-analytics";
import { analyzeSecForensics } from "../math/sec-forensics";
import { hasInvalidValuationInput } from "../math/valuation-scenarios";
import type { ThesisDetail } from "../schemas/research";
import type { ThesisExportExtras } from "./formatters-sections";

export type { ThesisExportExtras };

function fmtPrice(value: number | null, currency: string): string {
  const sym = isoPricePrefix(currency);
  return formatFixedOrMissing(value, 2, sym);
}

function escapeHtml(text: string): string {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

const VERDICT_CN: Record<string, string> = { pass: "通过", watch: "观察", veto: "排除" };

function buildFilterHtml(thesis: ThesisDetail): string {
  const f = thesis.businessFilter;
  const rows: ReadonlyArray<[string, string]> = [
    ["收入韧性与客户粘性", VERDICT_CN[f.recurringRevenue] ?? f.recurringRevenue],
    ["定价权与竞争壁垒", VERDICT_CN[f.pricingPower] ?? f.pricingPower],
    ["资本回报与现金流质量", VERDICT_CN[f.capitalReturn] ?? f.capitalReturn],
    ["治理透明度与资本配置", VERDICT_CN[f.governance] ?? f.governance],
  ];
  const table = `<table><thead><tr><th>商业模式维度</th><th>评审结论</th></tr></thead><tbody>${rows
    .map(([k, v]) => `<tr><td>${k}</td><td><strong>${escapeHtml(v)}</strong></td></tr>`)
    .join("")}</tbody></table>`;
  const variantRows = [
    f.consensusView ? `<li><strong>市场一致预期：</strong>${escapeHtml(f.consensusView)}</li>` : "",
    f.variantPerception
      ? `<li><strong>核心预期差：</strong>${escapeHtml(f.variantPerception)}</li>`
      : "",
    f.keyDebate ? `<li><strong>未来 18 个月核心分歧：</strong>${escapeHtml(f.keyDebate)}</li>` : "",
    f.preMortem ? `<li><strong>逆向压力推演：</strong>${escapeHtml(f.preMortem)}</li>` : "",
  ].filter(Boolean);
  return variantRows.length > 0 ? `${table}<ul>${variantRows.join("")}</ul>` : table;
}

function buildScenarioHtml(thesis: ThesisDetail, currency: string): string {
  const { valuation } = thesis;
  if (hasInvalidValuationInput(thesis)) {
    return "<p>估值输入待完善，暂不生成三情景估值表。</p>";
  }
  const unset = describeUnsetScenarios(valuation);
  if (unset) return `<p>三情景目标价、年化回报与赔率：${unset}</p>`;
  const rows = [
    ["悲观", valuation.bear],
    ["中性", valuation.base],
    ["乐观", valuation.bull],
  ] as const;
  const body = rows
    .map(
      ([label, item]) =>
        `<tr><td>${label}</td><td>${fmtPrice(item.eps, currency)}</td><td>${item.peMultiple}x</td><td>${fmtPrice(item.targetPrice, currency)}</td><td>${Math.round(item.probability * 100)}%</td><td>${item.cagrPct}%</td></tr>`,
    )
    .join("");
  return `<table><thead><tr><th>情景</th><th>EPS</th><th>PE</th><th>目标价</th><th>权重</th><th>年化 CAGR</th></tr></thead><tbody>${body}</tbody></table>`;
}

function buildExpectationsHtml(
  thesis: ThesisDetail,
  currency: string,
  extras?: ThesisExportExtras,
): string {
  if (hasInvalidValuationInput(thesis)) {
    return "<p><strong>估值状态：</strong>估值输入待完善（请先补齐三情景 EPS 与 PE 假设）</p>";
  }
  const quality = analyzeSecQuality(extras?.secSnapshot?.annuals ?? []);
  const exp = calculateImpliedExpectations({
    summary: thesis.valuation,
    trailingEps: quality?.latestEps,
  });
  const impliedLine =
    exp.impliedEpsCagrPct !== null
      ? ` ｜ <strong>市场隐含 EPS 增速：</strong>${exp.impliedEpsCagrPct}%`
      : "";
  return `<p><strong>安全边际：</strong>${formatPct(exp.marginOfSafetyPct)}${exp.marginOfSafetyPct === null ? `（${describeMissingMargin(thesis.valuation)}）` : ""} ｜ <strong>15% CAGR 买点：</strong>${fmtPrice(exp.hurdleEntry15, currency)} ｜ <strong>20% CAGR 买点：</strong>${fmtPrice(exp.hurdleEntry20, currency)}${impliedLine}</p>`;
}

function buildForensicsSectionHtml(extras?: ThesisExportExtras): string | null {
  const forensics = analyzeSecForensics(
    extras?.secSnapshot?.annuals ?? [],
    extras?.secSnapshot?.quarterlies ?? [],
  );
  if (!forensics) return null;
  const flags = forensics.redFlags
    .map(
      (f) =>
        `<li><strong>[${escapeHtml(f.severity)}] ${escapeHtml(f.label)}：</strong>${escapeHtml(f.detail)}</li>`,
    )
    .join("");
  return `<h2>五、SEC 财务法证评级</h2><p><strong>评分：</strong>${forensics.forensicScore}/100（${escapeHtml(forensics.forensicGradeLabel)}） · ROIC ${forensics.roicPct ?? "—"}% · SBC/OCF ${forensics.sbcPctOfOcf ?? "—"}%</p>${flags ? `<ul>${flags}</ul>` : ""}`;
}

function buildReviewSectionHtml(extras?: ThesisExportExtras): string | null {
  const latestReview = extras?.quarterlyReviews?.[0];
  const latestRun = extras?.agentRuns?.[0];
  if (!latestReview && !latestRun) return null;
  const items = [
    latestReview
      ? `<li><strong>${escapeHtml(latestReview.quarterLabel)} 季度复盘：</strong>${escapeHtml(latestReview.summary)}</li>`
      : "",
    latestRun
      ? `<li><strong>投委会裁决（材料完整度 ${latestRun.briefing.convictionScore}%）：</strong>${escapeHtml(latestRun.briefing.verdict)}</li>`
      : "",
  ]
    .filter(Boolean)
    .join("");
  return `<h2>七、最新复盘与投委会结论</h2><ul>${items}</ul>`;
}

function buildExtraSectionsHtml(thesis: ThesisDetail, extras?: ThesisExportExtras): string[] {
  const sections: string[] = [];
  if (thesis.crossChecks.length > 0) {
    const ccItems = thesis.crossChecks
      .map(
        (cc) =>
          `<li><strong>${escapeHtml(cc.peerCompany)}</strong>（${escapeHtml(cc.topic)} · ${escapeHtml(cc.sourceAnchor)}）：${escapeHtml(cc.statement)} → ${escapeHtml(cc.takeaway)}</li>`,
      )
      .join("");
    sections.push(`<h2>三、一阶资料与产业链交叉印证</h2><ul>${ccItems}</ul>`);
  }
  const forensicsHtml = buildForensicsSectionHtml(extras);
  if (forensicsHtml) sections.push(forensicsHtml);
  if (thesis.catalysts.length > 0) {
    const catHtml = thesis.catalysts
      .map(
        (c) =>
          `<li><strong>[${escapeHtml(c.status)}] ${escapeHtml(c.dateLabel)} · ${escapeHtml(c.title)}</strong> — ${escapeHtml(c.verificationMetric)}</li>`,
      )
      .join("");
    sections.push(`<h2>六、催化剂日程</h2><ul>${catHtml}</ul>`);
  }
  const reviewHtml = buildReviewSectionHtml(extras);
  if (reviewHtml) sections.push(reviewHtml);
  return sections;
}

function buildDisciplineListHtml(thesis: ThesisDetail, currency: string): string {
  if (thesis.disciplineEntries.length === 0) return "";
  const omitted = Math.max(0, thesis.disciplineEntries.length - 5);
  const items = thesis.disciplineEntries
    .slice(0, 5)
    .map(
      (d) =>
        `<li><code>${escapeHtml(d.createdAt.slice(0, 10))}</code> [${escapeHtml(d.action.toUpperCase())} @ ${fmtPrice(d.priceAnchor, currency)}] 离场条件：${escapeHtml(d.exitRule)}</li>`,
    )
    .join("");
  const tail =
    omitted > 0 ? `<li><em>（其余 ${omitted} 条历史记录已归档至 JSON 备份）</em></li>` : "";
  return `<h2>八、交易纪律与复盘留痕</h2><ul>${items}${tail}</ul>`;
}

export function formatGoogleDocHtml(thesis: ThesisDetail, extras?: ThesisExportExtras): string {
  const { valuation } = thesis;
  const incomplete = hasInvalidValuationInput(thesis);
  const currency = resolveThesisCurrency({
    ticker: thesis.ticker,
    secReportingCurrency: extras?.secSnapshot?.reportingCurrency,
  });
  const ratio = incomplete ? "待完善" : formatSummaryOdds(valuation);
  const unset = describeUnsetScenarios(valuation);
  const expectedTarget = incomplete
    ? "待完善"
    : (unset ?? fmtPrice(valuation.expectedTargetPrice, currency));
  const hypHtml = thesis.hypotheses
    .map(
      (h) =>
        `<li><strong>${escapeHtml(h.title)}</strong>（${escapeHtml(h.metricLabel)}：${escapeHtml(h.threshold)}）<br/>${escapeHtml(h.note)}</li>`,
    )
    .join("");

  return [
    "<!doctype html>",
    '<html lang="zh-CN"><head><meta charset="utf-8" />',
    `<title>${escapeHtml(thesis.companyName)} (${escapeHtml(thesis.ticker)}) — KANON 机构研报</title>`,
    "<style>body{font-family:-apple-system,PingFang SC,sans-serif;max-width:780px;margin:40px auto;padding:0 24px;line-height:1.7;color:CanvasText;background:Canvas}h1{font-size:24px;letter-spacing:-0.02em;border-bottom:2px solid CanvasText;padding-bottom:10px}h2{font-size:16px;margin-top:28px;border-bottom:1px solid silver;padding-bottom:6px}table{width:100%;border-collapse:collapse;margin:14px 0;font-size:14px}th,td{border:1px solid silver;padding:8px 10px;text-align:left}code{font-family:ui-monospace,monospace}@media print{body{margin:0;max-width:none}}</style>",
    "</head><body>",
    `<h1>${escapeHtml(thesis.indexLabel)} · ${escapeHtml(thesis.companyName)} (${escapeHtml(thesis.ticker)})</h1>`,
    `<p><strong>赛道：</strong>${escapeHtml(thesis.sectorTag)} ｜ <strong>当前价：</strong>${fmtPrice(thesis.currentPrice, currency)} ｜ <strong>赔率比：</strong>${ratio} ｜ <strong>期望目标价：</strong>${expectedTarget}</p>`,
    buildExpectationsHtml(thesis, currency, extras),
    `<h2>一、核心投资论点与商业质量评估</h2><p>${escapeHtml(thesis.convictionSummary)}</p>`,
    buildFilterHtml(thesis),
    `<h2>二、可证伪核心假设（${thesis.hypotheses.length} 条）</h2><ol>${hypHtml}</ol>`,
    `<h2>四、${thesis.horizonYears} 年三情景估值赔率表</h2>`,
    buildScenarioHtml(thesis, currency),
    ...buildExtraSectionsHtml(thesis, extras),
    buildDisciplineListHtml(thesis, currency),
    "<p><em>由 KANON 卡农生成 · 研究，有自己的节奏。</em></p>",
    "</body></html>",
  ]
    .filter(Boolean)
    .join("\n");
}

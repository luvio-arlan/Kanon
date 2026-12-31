import {
  formatFixedOrMissing,
  formatPct,
  formatSummaryOdds,
  MISSING_VALUE,
} from "../math/display/display-format";
import { tickerPricePrefix } from "../math/display/price-prefix";
import { describeUnsetScenarios } from "../math/display/scenario-report";
import { calculateImpliedExpectations, describeMissingMargin } from "../math/implied-expectations";
import { analyzeSecQuality, valuationEps } from "../math/sec-analytics";
import { hasInvalidValuationInput } from "../math/valuation-scenarios";
import type { ThesisDetail } from "../schemas/research";
import type { ValuationCaseResult } from "../schemas/thesis";
import type { ThesisExportExtras } from "./formatters-sections";

function scenarioRow(label: string, item: ValuationCaseResult, cur: string): string {
  return `| ${label} | ${cur}${item.eps} | ${item.peMultiple}x | ${Math.round(item.probability * 100)}% | ${cur}${item.targetPrice.toFixed(2)} | ${item.returnPct}% | ${item.cagrPct}% |`;
}

export function formatScenarioSection(thesis: ThesisDetail): string[] {
  const { valuation } = thesis;
  const heading = `## 四、三情景估值赔率表（${thesis.horizonYears} 年）`;
  if (hasInvalidValuationInput(thesis)) {
    return [heading, "> 估值输入待完善，暂不输出三情景目标价与赔率测算。"];
  }
  const unset = describeUnsetScenarios(valuation);
  if (unset) return [heading, `> 三情景目标价、年化回报与赔率：${unset}。`];
  const cur = tickerPricePrefix(thesis.ticker);
  return [
    heading,
    "| 情景 | EPS | 合理 PE | 权重 | 目标价 | 总空间 | 年化 CAGR |",
    "| :--- | :---: | :---: | :---: | :---: | :---: | :---: |",
    scenarioRow("悲观", valuation.bear, cur),
    scenarioRow("中性", valuation.base, cur),
    scenarioRow("乐观", valuation.bull, cur),
    "",
    `- **赔率比（Upside / Downside）**：${formatSummaryOdds(valuation)} ｜ **概率期望目标价**：${cur}${valuation.expectedTargetPrice.toFixed(2)}`,
  ];
}

export function formatExpectationsSection(
  thesis: ThesisDetail,
  extras?: ThesisExportExtras,
): string[] {
  if (hasInvalidValuationInput(thesis)) return [];
  const quality = analyzeSecQuality(extras?.secSnapshot?.annuals ?? []);
  const exp = calculateImpliedExpectations({
    summary: thesis.valuation,
    trailingEps: valuationEps(thesis.ticker, extras?.secSnapshot).value,
  });
  const cur = tickerPricePrefix(thesis.ticker);
  const lines = [
    "## 五、反向估值预期与买点标尺（Expectations Investing）",
    `- **相对中性目标安全边际**：${formatPct(exp.marginOfSafetyPct)}（相对概率期望：${formatPct(exp.expectedMarginOfSafetyPct)}）${exp.marginOfSafetyPct === null ? `（${describeMissingMargin(thesis.valuation)}）` : ""}`,
    `- **15% 年化回报安全买点**：${formatFixedOrMissing(exp.hurdleEntry15, 2, cur)} ｜ **20% 年化回报安全买点**：${formatFixedOrMissing(exp.hurdleEntry20, 2, cur)}`,
    `- **现价隐含远期 EPS（按中性 PE）**：${formatFixedOrMissing(exp.impliedEpsAtBasePe, 2, cur)}${exp.impliedEpsCagrPct !== null ? `（隐含复合增速 ${exp.impliedEpsCagrPct}%）` : ""}`,
  ];
  if (quality) {
    lines.push(
      `- **SEC 历史质量画像（${quality.yearsCovered} 年）**：${quality.qualityLabel} · 营收 CAGR ${quality.revenueCagrPct ?? "—"}% · 均值毛利率 ${quality.avgGrossMarginPct ?? "—"}% · FCF 转化率 ${quality.fcfConversionPct ?? "—"}%`,
    );
  }
  return lines;
}

export function formatValuationCsvCells(t: ThesisDetail): string[] {
  if (hasInvalidValuationInput(t)) {
    return ["估值输入待完善", "估值输入待完善", "估值输入待完善", "", "", "", "", ""];
  }
  const unset = describeUnsetScenarios(t.valuation);
  if (unset) {
    return [unset, unset, unset, ...Array.from({ length: 5 }, () => MISSING_VALUE)];
  }
  const ratio = formatSummaryOdds(t.valuation);
  const exp = calculateImpliedExpectations({ summary: t.valuation });
  return [
    t.valuation.bear.targetPrice.toFixed(2),
    t.valuation.base.targetPrice.toFixed(2),
    t.valuation.bull.targetPrice.toFixed(2),
    t.valuation.upsidePct.toFixed(1),
    formatFixedOrMissing(exp.marginOfSafetyPct, 1),
    formatFixedOrMissing(exp.hurdleEntry15, 2),
    t.valuation.base.cagrPct.toFixed(1),
    ratio,
  ];
}

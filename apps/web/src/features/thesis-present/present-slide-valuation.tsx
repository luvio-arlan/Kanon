import {
  comparableOdds,
  formatPct,
  formatSummaryOdds,
  isOddsAtLeast,
  isUntouchedScenarioSet,
  type ThesisDetail,
  UNSET_SCENARIO_REASON,
} from "@kanon/core";
import { formatTargetPrice } from "@kanon/ui";
import {
  fmtSignedPct,
  KpiStrip,
  type KpiStripItem,
  type PresentSlideData,
  pctTone,
  toneClass,
} from "./present-slide";

function ValuationCaseRow(p: {
  label: string;
  currency: string;
  row: ThesisDetail["valuation"]["base"];
  emphasized?: boolean;
}) {
  return (
    <tr
      className={`transition-colors duration-150 ease-[var(--ease-kanon)] hover:bg-canvas/55 ${p.emphasized ? "bg-canvas/45" : ""}`}
    >
      <td className="px-2 py-3 font-sans font-medium text-ink-primary">{p.label}</td>
      <td className="px-2 py-3 text-right text-ink-secondary">
        {formatPct(p.row.probability * 100, 0)}
      </td>
      <td className="px-2 py-3 text-right font-semibold text-ink-primary">
        {formatTargetPrice(p.row.targetPrice, p.currency)}
      </td>
      <td className={`px-2 py-3 text-right ${toneClass(pctTone(p.row.returnPct, 0.1))}`}>
        {fmtSignedPct(p.row.returnPct)}
      </td>
      <td className={`px-2 py-3 text-right ${toneClass(pctTone(p.row.cagrPct, 15))}`}>
        {fmtSignedPct(p.row.cagrPct)}
      </td>
    </tr>
  );
}

function buildValuationSummary(data: PresentSlideData): KpiStripItem[] {
  const { valuation } = data.thesis;
  const rr = comparableOdds(valuation) ?? null;
  return [
    { label: "期望目标价", value: formatTargetPrice(valuation.expectedTargetPrice, data.currency) },
    {
      label: "中性上行",
      value: fmtSignedPct(valuation.upsidePct),
      tone: pctTone(valuation.upsidePct, 0.1),
    },
    {
      label: "悲观回撤",
      value: fmtSignedPct(valuation.bear.returnPct),
      tone: valuation.bear.returnPct < 0 ? "fail" : undefined,
    },
    {
      label: "非对称赔率",
      value: formatSummaryOdds(valuation, { explainMissing: true }),
      tone: isOddsAtLeast(rr, 2) ? "pass" : undefined,
    },
  ];
}

export function SlideValuation({ data }: { data: PresentSlideData }) {
  const { valuation } = data.thesis;
  if (isUntouchedScenarioSet(valuation)) {
    return (
      <section className="space-y-6">
        <h2 className="text-2xl font-semibold tracking-tight text-ink-primary">三情景估值与赔率</h2>
        <p className="border-y border-hairline py-6 text-sm text-ink-muted">
          {UNSET_SCENARIO_REASON}，请在研究画布第 4 步填写 EPS 与 PE 假设。
        </p>
      </section>
    );
  }
  return (
    <section className="space-y-6">
      <h2 className="text-2xl font-semibold tracking-tight text-ink-primary">三情景估值与赔率</h2>
      <div className="kanon-scroll-thin kanon-scroll-x overflow-x-auto border-y border-hairline">
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="border-b border-hairline text-xs text-ink-muted">
              <th className="px-2 py-3 font-medium">情景</th>
              <th className="px-2 py-3 text-right font-medium">概率</th>
              <th className="px-2 py-3 text-right font-medium">目标价</th>
              <th className="px-2 py-3 text-right font-medium">潜在收益</th>
              <th className="px-2 py-3 text-right font-medium">年化复合</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-hairline font-figure tabular-nums">
            <ValuationCaseRow label="悲观情景" currency={data.currency} row={valuation.bear} />
            <ValuationCaseRow
              label="中性情景"
              currency={data.currency}
              row={valuation.base}
              emphasized
            />
            <ValuationCaseRow label="乐观情景" currency={data.currency} row={valuation.bull} />
          </tbody>
        </table>
      </div>
      <KpiStrip items={buildValuationSummary(data)} />
    </section>
  );
}

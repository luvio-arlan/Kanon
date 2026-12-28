import {
  comparableOdds,
  formatPct,
  formatSummaryOdds,
  type GuidanceCommitment,
  type GuidanceCredibility,
  isOddsAtLeast,
  type RedlineChange,
  type RedlineSection,
  type RedlineStats,
  type ThesisDetail,
} from "@kanon/core";
import { Badge, formatMoney, formatQuotePrice } from "@kanon/ui";
import { CompanyMark } from "@/shared/components/company/company-mark";

export interface PresentRedlineSummary {
  form: string;
  currentPeriod: string;
  previousPeriod: string;
  sectionCode: RedlineSection;
  stats: RedlineStats | null;
  changes: readonly RedlineChange[];
}

export interface PresentSlideData {
  thesis: ThesisDetail;
  currency: string;
  credibility: GuidanceCredibility;
  guidance: readonly GuidanceCommitment[];
  redline: PresentRedlineSummary | null;
}

const HYP_META: Record<
  ThesisDetail["hypotheses"][number]["status"],
  { label: string; variant: "pass" | "default" | "warn" | "fail" }
> = {
  validated: { label: "已验证", variant: "pass" },
  watching: { label: "跟踪中", variant: "default" },
  warning: { label: "预警", variant: "warn" },
  invalidated: { label: "证伪", variant: "fail" },
};

export const fmtSignedPct = (v: number) => `${v >= 0 ? "+" : ""}${formatPct(v)}`;

export interface KpiStripItem {
  label: string;
  value: string;
  tone?: "pass" | "fail";
}

function toneClass(tone?: "pass" | "fail"): string {
  if (tone === "pass") return "text-status-pass";
  if (tone === "fail") return "text-status-fail";
  return "text-ink-primary";
}

function pctTone(v: number, passFloor = 15): "pass" | "fail" | undefined {
  if (v >= passFloor) return "pass";
  return v < 0 ? "fail" : undefined;
}

export function KpiStrip({ items }: { items: readonly KpiStripItem[] }) {
  return (
    <div className="grid grid-cols-2 divide-y divide-hairline border-y border-hairline sm:grid-cols-4 sm:divide-x sm:divide-y-0">
      {items.map((item) => (
        <div key={item.label} className="px-4 py-3.5 sm:py-4 sm:first:pl-0">
          <div className="text-xs text-ink-muted">{item.label}</div>
          <div
            className={`mt-1 font-figure text-2xl font-light tracking-[-0.03em] tabular-nums ${toneClass(item.tone)}`}
          >
            {item.value}
          </div>
        </div>
      ))}
    </div>
  );
}

function CompanyHeading({ thesis }: { thesis: ThesisDetail }) {
  return (
    <h1 className="flex items-center gap-4 text-3xl font-semibold tracking-tight text-ink-primary">
      <CompanyMark ticker={thesis.ticker} size={48} />
      {thesis.companyName}
    </h1>
  );
}

export function SlideConclusion({ data }: { data: PresentSlideData }) {
  const { thesis, currency } = data;
  const kpis: KpiStripItem[] = [
    {
      label: `参考价 · ${thesis.updatedAt.slice(0, 10)} 保存`,
      value: formatQuotePrice(thesis.currentPrice, currency),
    },
    {
      label: "期望回报",
      value: fmtSignedPct(thesis.valuation.expectedReturnPct),
      tone: pctTone(thesis.valuation.expectedReturnPct, 15),
    },
    {
      label: "赔率",
      value: formatSummaryOdds(thesis.valuation),
      tone: isOddsAtLeast(comparableOdds(thesis.valuation), 2) ? "pass" : undefined,
    },
    { label: "期限", value: thesis.horizonLabel },
  ];
  return (
    <section className="space-y-6">
      <div className="space-y-2.5">
        <div className="flex flex-wrap items-center gap-2 font-figure tabular-nums text-xs text-ink-muted">
          <span className="font-semibold text-ink-primary">{thesis.ticker}</span>
          <span>·</span>
          <span>{thesis.sectorTag}</span>
          <Badge variant="default">{thesis.status === "active" ? "跟踪中" : "暂不纳入"}</Badge>
        </div>
        <CompanyHeading thesis={thesis} />
        <p className="max-w-3xl text-base leading-relaxed text-ink-secondary">
          {thesis.convictionSummary}
        </p>
      </div>
      <KpiStrip items={kpis} />
      {thesis.businessFilter.variantPerception ? (
        <div className="border-t border-hairline pt-4">
          <div className="text-xs font-medium text-ink-muted">核心预期差</div>
          <p className="mt-1.5 text-sm leading-relaxed text-ink-primary">
            {thesis.businessFilter.variantPerception}
          </p>
        </div>
      ) : null}
    </section>
  );
}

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
        {formatMoney(p.row.targetPrice, p.currency)}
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
    { label: "期望目标价", value: formatMoney(valuation.expectedTargetPrice, data.currency) },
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
      value: formatSummaryOdds(valuation),
      tone: isOddsAtLeast(rr, 2) ? "pass" : undefined,
    },
  ];
}

export function SlideValuation({ data }: { data: PresentSlideData }) {
  const { valuation } = data.thesis;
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

export function SlideHypotheses({ data }: { data: PresentSlideData }) {
  return (
    <section className="space-y-6">
      <h2 className="text-2xl font-semibold tracking-tight text-ink-primary">核心假设状态</h2>
      {data.thesis.hypotheses.length === 0 ? (
        <p className="border-y border-hairline py-6 text-sm text-ink-muted">
          尚未设定核心假设，请在研究画布第 2 步补充可量化与可证伪的核心逻辑。
        </p>
      ) : (
        <div className="divide-y divide-hairline border-y border-hairline">
          {data.thesis.hypotheses.map((h, idx) => (
            <div key={h.id} className="space-y-1.5 py-3.5">
              <div className="flex items-center gap-2.5">
                <span className="font-figure text-xs tabular-nums text-ink-muted">
                  {String(idx + 1).padStart(2, "0")}
                </span>
                <Badge variant={HYP_META[h.status].variant}>{HYP_META[h.status].label}</Badge>
                <span className="text-sm font-semibold text-ink-primary">{h.title}</span>
              </div>
              <div className="pl-7 font-figure text-xs tabular-nums text-ink-muted">
                {h.metricLabel} · 阈值 {h.threshold}
              </div>
              {h.note ? <p className="pl-7 text-sm text-ink-secondary">{h.note}</p> : null}
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

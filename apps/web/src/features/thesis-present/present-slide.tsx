import {
  comparableOdds,
  formatPct,
  formatSummaryOdds,
  type GuidanceCommitment,
  type GuidanceCredibility,
  isOddsAtLeast,
  isUntouchedScenarioSet,
  MISSING_VALUE,
  type RedlineChange,
  type RedlineSection,
  type RedlineStats,
  type ThesisDetail,
} from "@kanon/core";
import { Badge, formatQuotePrice } from "@kanon/ui";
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

export function toneClass(tone?: "pass" | "fail"): string {
  if (tone === "pass") return "text-status-pass";
  if (tone === "fail") return "text-status-fail";
  return "text-ink-primary";
}

export function pctTone(v: number, passFloor = 15): "pass" | "fail" | undefined {
  if (v >= passFloor) return "pass";
  return v < 0 ? "fail" : undefined;
}

export function KpiStrip({ items }: { items: readonly KpiStripItem[] }) {
  return (
    <div className="grid grid-cols-2 divide-hairline border-y border-hairline sm:grid-cols-4 sm:divide-x">
      {items.map((item) => (
        <div
          key={item.label}
          className="border-hairline px-4 py-3.5 first:pl-0 max-sm:odd:pl-0 max-sm:nth-[n+3]:border-t sm:py-4"
        >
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
  const unset = isUntouchedScenarioSet(thesis.valuation);
  const kpis: KpiStripItem[] = [
    {
      label: thesis.referencePriceSetAt
        ? `参考价 · ${thesis.referencePriceSetAt.slice(0, 10)} 保存`
        : "参考价 · 保存日期未记录",
      value: formatQuotePrice(thesis.currentPrice, currency),
    },
    {
      label: "期望回报",
      value: unset ? MISSING_VALUE : fmtSignedPct(thesis.valuation.expectedReturnPct),
      tone: unset ? undefined : pctTone(thesis.valuation.expectedReturnPct, 15),
    },
    {
      label: "赔率",
      value: formatSummaryOdds(thesis.valuation, { explainMissing: true }),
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
        <div>
          <div className="text-xs font-medium text-ink-muted">核心预期差</div>
          <p className="mt-1.5 text-sm leading-relaxed text-ink-primary">
            {thesis.businessFilter.variantPerception}
          </p>
        </div>
      ) : null}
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

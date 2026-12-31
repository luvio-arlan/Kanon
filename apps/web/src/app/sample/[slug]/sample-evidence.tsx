import { type CrossCheck, formatPct, type StaticSampleDossier } from "@kanon/core";
import { Badge, cn, formatMoney } from "@kanon/ui";
import { PeriodComparison } from "@/shared/components/financial/period-comparison";
import { SAMPLE_BODY, SAMPLE_ITEM_TITLE, SAMPLE_META, SampleStep } from "./sample-layout";

const QUARTERS_SHOWN = 7;

const ALIGNMENT_META = {
  aligned: { variant: "pass" as const, label: "一致" },
  divergent: { variant: "warn" as const, label: "分歧" },
  pending: { variant: "titanium" as const, label: "待核对" },
};

type SampleProps = { sample: StaticSampleDossier; currency: string };
type Bar = { label: string; revenue: number; note: string; guided: boolean };

function readBars({ secSnapshot, brief }: StaticSampleDossier): Bar[] {
  const quarters = secSnapshot?.quarterlies.slice(-QUARTERS_SHOWN) ?? [];
  const actual = quarters.flatMap((q) =>
    q.revenue === null
      ? []
      : [
          {
            label: q.periodLabel,
            revenue: q.revenue,
            note: formatPct(q.grossMarginPct),
            guided: false,
          },
        ],
  );
  const guided = {
    label: brief.outlook.periodLabel,
    revenue: brief.outlook.revenueB * 1e9,
    note: "指引",
    guided: true,
  };
  return [...actual, guided];
}

function RevenueBars({ sample, currency }: SampleProps) {
  const bars = readBars(sample);
  const peak = Math.max(...bars.map((bar) => bar.revenue));
  return (
    <figure>
      <figcaption className="flex flex-wrap items-baseline justify-between gap-x-4">
        <span className={SAMPLE_ITEM_TITLE}>单季营收与毛利率</span>
        <span className={SAMPLE_META}>
          十亿{currency === "USD" ? "美元" : ` ${currency}`} · 虚线为{sample.brief.outlook.note}
        </span>
      </figcaption>
      <ol className="mt-5 flex items-end gap-1.5 sm:gap-3">
        {bars.map((bar) => (
          <li key={bar.label} className="min-w-0 flex-1 text-center">
            <span className="font-figure text-xs font-medium tabular-nums text-ink-primary">
              {(bar.revenue / 1e9).toFixed(0)}
            </span>
            <span aria-hidden="true" className="mt-1.5 flex h-36 items-end sm:h-44">
              <span
                className={cn(
                  "block w-full rounded-t-item",
                  bar.guided ? "border border-b-0 border-dashed border-voice" : "bg-voice",
                )}
                style={{ height: `${(bar.revenue / peak) * 100}%` }}
              />
            </span>
            <span className="block border-t border-hairline pt-2 font-figure text-xs tabular-nums text-ink-secondary">
              {bar.label.slice(5)}
              <span className="block text-ink-muted">{bar.label.slice(0, 4)}</span>
            </span>
            <span className={cn(SAMPLE_META, "mt-1 hidden font-figure tabular-nums sm:block")}>
              {bar.note}
            </span>
          </li>
        ))}
      </ol>
      {sample.brief.chartNote ? (
        <p className={cn(SAMPLE_META, "mt-4")}>{sample.brief.chartNote}</p>
      ) : null}
    </figure>
  );
}

function CrossCheckRow({ check }: { check: CrossCheck }) {
  const meta = ALIGNMENT_META[check.alignment];
  return (
    <li className="py-6 last:pb-0">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
        <h3 className={SAMPLE_ITEM_TITLE}>{check.topic}</h3>
        <Badge variant={meta.variant}>{meta.label}</Badge>
      </div>
      <p className={cn(SAMPLE_BODY, "mt-1")}>
        {check.statement}
        {check.takeaway}
      </p>
      <p className={cn(SAMPLE_META, "mt-2.5")}>
        {check.peerCompany} · {check.sourceAnchor}
      </p>
    </li>
  );
}

function AnnualTable({ sample, currency }: SampleProps) {
  const annuals = sample.secSnapshot?.annuals.slice(-4) ?? [];
  const amount = (value: number | null) =>
    formatMoney(value, currency, { scale: "B", maximumFractionDigits: 1 });
  return (
    <div>
      <h3 className={SAMPLE_ITEM_TITLE}>四个财年</h3>
      <table className="mt-3 w-full text-right text-reading tabular-nums">
        <thead className="text-xs text-ink-muted">
          <tr>
            <th scope="col" className="pb-2 text-left font-normal">
              财年
            </th>
            {["营收", "毛利率", "自由现金流"].map((label) => (
              <th key={label} scope="col" className="pb-2 font-normal">
                {label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="font-figure text-ink-primary">
          {annuals.map((row) => (
            <tr key={row.fiscalYear} className="border-t border-hairline">
              <th scope="row" className="py-3 text-left font-normal text-ink-secondary">
                {row.fiscalYear}
              </th>
              <td>{amount(row.revenue)}</td>
              <td>{formatPct(row.grossMarginPct)}</td>
              <td>{amount(row.freeCashFlow)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className={cn(SAMPLE_META, "mt-3")}>
        数据取自 SEC 披露。自由现金流为经营现金流减资本开支。
      </p>
    </div>
  );
}

function InteractiveComparison({ sample }: { sample: StaticSampleDossier }) {
  const sec = sample.secSnapshot;
  if (!sec) return null;
  const {
    ticker,
    source,
    fetchedAt,
    reportingCurrency,
    fxToUsd,
    adrRatio,
    annuals,
    quarterlies,
    quarterlySource,
  } = sec;
  return (
    <section
      id="sample-comparison"
      aria-labelledby="sample-comparison-name"
      className="scroll-mt-20"
    >
      <div className="mb-2 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h3 className={SAMPLE_ITEM_TITLE} id="sample-comparison-name">
          对比两期财报
        </h3>
        <span className={SAMPLE_META}>
          {ticker} · 样例截至 {sample.asOfDate}
        </span>
      </div>
      <div className="-mx-4 border-y border-hairline sm:mx-0">
        <PeriodComparison
          sample
          snapshot={{
            ticker,
            source,
            fetchedAt,
            reportingCurrency,
            fxToUsd,
            adrRatio,
            annuals,
            quarterlies,
            quarterlySource,
          }}
        />
      </div>
    </section>
  );
}

export function SampleEvidence({ sample, currency }: SampleProps) {
  return (
    <SampleStep step={3}>
      <RevenueBars sample={sample} currency={currency} />
      <InteractiveComparison sample={sample} />
      <ul className="divide-y divide-hairline border-t border-hairline">
        {sample.thesis.crossChecks.map((check) => (
          <CrossCheckRow key={check.id} check={check} />
        ))}
      </ul>
      <AnnualTable sample={sample} currency={currency} />
    </SampleStep>
  );
}

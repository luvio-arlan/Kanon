import { formatPct, type StaticSampleDossier } from "@kanon/core";
import { cn, formatMoney } from "@kanon/ui";
import { SAMPLE_BODY, SAMPLE_ITEM_TITLE, SAMPLE_META, SampleStep } from "./sample-layout";

type SampleProps = { sample: StaticSampleDossier; currency: string };

function readCases({ thesis: { valuation }, brief: { drivers } }: StaticSampleDossier) {
  return [
    { key: "bear", label: "悲观", row: valuation.bear, driver: drivers.bear },
    { key: "base", label: "中性", row: valuation.base, driver: drivers.base },
    { key: "bull", label: "乐观", row: valuation.bull, driver: drivers.bull },
  ];
}

function PriceAxis({ sample, currency }: SampleProps) {
  const cases = readCases(sample);
  const { currentPrice, valuation } = sample.thesis;
  const low = Math.log(valuation.bear.targetPrice);
  const span = Math.log(valuation.bull.targetPrice) - low;
  const at = (price: number) => `${((Math.log(price) - low) / span) * 100}%`;
  const money = (price: number) => formatMoney(price, currency, { maximumFractionDigits: 0 });
  return (
    <div aria-hidden="true" className="px-8 pt-9 pb-14">
      <div className="relative h-1.5 rounded-pill bg-voice-soft">
        <span
          className="absolute inset-y-0 left-0 rounded-pill bg-voice"
          style={{ width: at(currentPrice) }}
        />
        <span
          className="absolute -top-9 -translate-x-1/2 whitespace-nowrap font-figure text-xs font-semibold tabular-nums text-ink-primary"
          style={{ left: at(currentPrice) }}
        >
          现价 {money(currentPrice)}
        </span>
        <span
          className="absolute top-1/2 size-4 -translate-x-1/2 -translate-y-1/2 rounded-pill border-[3px] border-voice bg-surface"
          style={{ left: at(currentPrice) }}
        />
        {cases.map(({ key, label, row }) => (
          <span
            key={key}
            className="absolute top-4 -translate-x-1/2 whitespace-nowrap text-center text-xs text-ink-muted"
            style={{ left: at(row.targetPrice) }}
          >
            {label}
            <span className="block font-figure tabular-nums text-ink-secondary">
              {money(row.targetPrice)}
            </span>
          </span>
        ))}
      </div>
    </div>
  );
}

function ScenarioRow({ entry, currency }: SamplePropsOf<ReturnType<typeof readCases>[number]>) {
  const { label, row, driver } = entry;
  return (
    <li className="grid gap-x-6 gap-y-1 py-6 last:pb-0 sm:grid-cols-[minmax(0,1fr)_auto]">
      <h3 className={SAMPLE_ITEM_TITLE}>
        {label}：{driver.story}
      </h3>
      <p className="font-figure text-reading font-semibold leading-[1.6] tabular-nums text-ink-primary sm:text-right">
        年化 {formatPct(row.cagrPct, 1, { signed: true })}
      </p>
      <p className={cn(SAMPLE_BODY, "sm:col-span-2")}>
        三年后营收{" "}
        {formatMoney(driver.revenueB * 1e9, currency, {
          scale: "B",
          maximumFractionDigits: 0,
        })}
        ，营业利润率 {formatPct(driver.operatingMarginPct, 0)}，对应每股收益{" "}
        {formatMoney(row.eps, currency)}；给 {row.peMultiple} 倍市盈率，目标价{" "}
        {formatMoney(row.targetPrice, currency, { maximumFractionDigits: 0 })}。
      </p>
    </li>
  );
}

type SamplePropsOf<T> = { entry: T; currency: string };

export function SampleValuation({ sample, currency }: SampleProps) {
  const { impliedEpsAtBasePe, trailingEps, brief, thesis } = sample;
  return (
    <SampleStep step={4}>
      <div>
        <h3 className={SAMPLE_ITEM_TITLE}>今天的价格要求什么</h3>
        <p className={cn(SAMPLE_BODY, "mt-1")}>
          按中性情景的 {thesis.valuation.base.peMultiple} 倍市盈率倒推，现价只要求每股收益{" "}
          {formatMoney(impliedEpsAtBasePe, currency)}；过去四个季度是{" "}
          {formatMoney(trailingEps, currency)}。
        </p>
      </div>
      <PriceAxis sample={sample} currency={currency} />
      <ul className="divide-y divide-hairline border-t border-hairline">
        {readCases(sample).map((entry) => (
          <ScenarioRow key={entry.key} entry={entry} currency={currency} />
        ))}
      </ul>
      <p className={SAMPLE_META}>
        作为对照，最近一季年化营收{" "}
        {formatMoney(brief.runRate.revenueB * 1e9, currency, {
          scale: "B",
          maximumFractionDigits: 0,
        })}
        ，营业利润率 {formatPct(brief.runRate.operatingMarginPct, 0)}。税率按{" "}
        {formatPct(brief.drivers.taxRatePct, 0)} 计算。情景是假设，不是预测。
      </p>
    </SampleStep>
  );
}

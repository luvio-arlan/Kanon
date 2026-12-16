"use client";

import {
  calculateImpliedExpectations,
  calculatePriceMarkerPosition,
  describeValuationGap,
  type ImpliedExpectations,
  type ValuationScenarioSummary,
} from "@kanon/core";
import { Badge, Card, currencyPrefix, RollingNumber } from "@kanon/ui";
import { AlertBellToggle } from "@/shared/components/alert-bell-toggle";
import { ScenarioBreachNotice } from "@/shared/components/valuation-signals";

const ZONE_META = {
  attractive: { label: "具吸引力", variant: "pass" as const },
  balanced: { label: "均衡", variant: "titanium" as const },
  stretched: { label: "偏紧", variant: "warn" as const },
};

function OddsRangeLegend(p: {
  summary: ValuationScenarioSummary;
  hurdle15: number;
  prefix: string;
}) {
  const { summary, hurdle15, prefix } = p;
  return (
    <div className="mt-3 flex flex-wrap items-center justify-between gap-2 font-mono text-xs tabular-nums">
      <span className="text-ink-muted">
        悲观 <RollingNumber value={summary.bear.targetPrice} prefix={prefix} decimals={1} />（
        <RollingNumber
          value={summary.bear.returnPct}
          suffix="%"
          decimals={1}
          signDisplay="exceptZero"
        />
        ）
      </span>
      <span className="inline-flex flex-wrap items-center gap-3">
        <span className="inline-flex items-center gap-1.5 text-status-pass">
          <span aria-hidden="true" className="h-2.5 w-[2px] rounded-pill bg-status-pass" />
          15% 买点 <RollingNumber value={hurdle15} prefix={prefix} decimals={1} />
        </span>
        <span className="inline-flex items-center gap-1.5 font-medium text-accent-coral">
          <span aria-hidden="true" className="h-2 w-2 rounded-pill bg-accent-coral" />
          参考价 <RollingNumber value={summary.currentPrice} prefix={prefix} decimals={2} />
        </span>
      </span>
      <span className="text-ink-muted">
        乐观 <RollingNumber value={summary.bull.targetPrice} prefix={prefix} decimals={1} />
      </span>
    </div>
  );
}

const TRACK_TRANSITION =
  "transition-[left] duration-200 ease-[var(--ease-kanon)] motion-reduce:transition-none";

function OddsRangeTrack(p: {
  summary: ValuationScenarioSummary;
  hurdle15: number;
  belowHurdle: boolean;
  prefix: string;
}) {
  const { summary, hurdle15, belowHurdle, prefix } = p;
  const { bear, base, bull, currentPrice } = summary;
  const pct = (val: number) =>
    calculatePriceMarkerPosition(val, bear.targetPrice, bull.targetPrice);
  const curPos = pct(currentPrice);
  const clampedCur = Math.max(1.5, Math.min(98.5, curPos));
  const basePos = pct(base.targetPrice);
  return (
    <div className="mt-5">
      <div
        role="img"
        aria-label={`当前价格位于情景区间 ${Math.round(curPos)}% 分位`}
        className="relative h-2 w-full rounded-pill bg-muted/85 shadow-input"
      >
        <div
          className={`absolute inset-y-0 rounded-pill transition-[left,width] duration-200 ease-[var(--ease-kanon)] motion-reduce:transition-none ${belowHurdle ? "bg-status-pass/35" : "bg-ink-primary/18"}`}
          style={{ left: `${Math.min(curPos, basePos)}%`, width: `${Math.abs(basePos - curPos)}%` }}
        />
        <div
          className={`absolute top-1/2 h-3.5 w-[2px] -translate-x-1/2 -translate-y-1/2 rounded-pill bg-status-pass/80 ${TRACK_TRANSITION}`}
          style={{ left: `${pct(hurdle15)}%` }}
          title={`15% 买点 ${prefix}${hurdle15.toFixed(1)}`}
        />
        <div
          className={`absolute top-1/2 h-4 w-[2px] -translate-x-1/2 -translate-y-1/2 rounded-pill bg-ink-primary/50 ${TRACK_TRANSITION}`}
          style={{ left: `${basePos}%` }}
          title={`中性目标 ${prefix}${base.targetPrice.toFixed(1)}`}
        />
        <div
          className={`absolute top-1/2 h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-pill bg-accent-coral shadow-button ring-4 ring-surface ${TRACK_TRANSITION}`}
          style={{ left: `${clampedCur}%` }}
          title={`参考价 ${prefix}${currentPrice.toFixed(2)}`}
        />
      </div>
      <OddsRangeLegend summary={summary} hurdle15={hurdle15} prefix={prefix} />
    </div>
  );
}

function ImpliedEpsCell({ exp, prefix }: { exp: ImpliedExpectations; prefix: string }) {
  return (
    <div className="min-w-0 sm:pl-4">
      <div className="font-sans text-xs text-ink-muted">
        {exp.impliedEpsCagrPct !== null ? "市场隐含 EPS 增速" : "参考价隐含远期 EPS"}
      </div>
      <div className="mt-1 truncate text-lg font-medium text-ink-primary">
        {exp.impliedEpsCagrPct !== null ? (
          <>
            <RollingNumber value={exp.impliedEpsCagrPct} suffix="%" decimals={1} />
            {exp.baseEpsCagrPct !== null ? (
              <span className="ml-1.5 text-xs font-normal text-ink-muted">
                vs {exp.baseEpsCagrPct.toFixed(1)}%
              </span>
            ) : null}
          </>
        ) : (
          <RollingNumber value={exp.impliedEpsAtBasePe} prefix={prefix} decimals={2} />
        )}
      </div>
    </div>
  );
}

function ExpectationsRow(p: { exp: ImpliedExpectations; thesisId?: string; prefix: string }) {
  const { exp, thesisId, prefix } = p;
  const gap = describeValuationGap(exp.marginOfSafetyPct);
  const mosTone = exp.marginOfSafetyPct >= 15 ? "text-status-pass" : "text-ink-primary";
  return (
    <div className="mt-6 grid grid-cols-2 gap-4 border-t border-hairline pt-5 font-mono tabular-nums sm:grid-cols-4 sm:gap-0 sm:divide-x sm:divide-hairline">
      <div className="min-w-0 sm:pr-4">
        <div className="font-sans text-xs text-ink-muted">
          {gap.kind === "premium" ? "溢价 · 参考价高于中性目标" : "安全边际 · 参考价较目标的折让"}
        </div>
        <div
          className={`mt-1 truncate text-lg font-medium ${gap.kind === "premium" ? "text-status-warn" : mosTone}`}
        >
          <RollingNumber value={gap.magnitudePct} suffix="%" decimals={1} />
        </div>
      </div>
      <div className="min-w-0 sm:px-4">
        <div className="flex items-center gap-1 font-sans text-xs text-ink-muted">
          <span>15% 年化安全买点</span>
          {thesisId && exp.hurdleEntry15 > 0 ? (
            <AlertBellToggle
              rule={{
                kind: "price_hurdle",
                thesisId,
                targetPrice: Number(exp.hurdleEntry15.toFixed(2)),
                direction: "below",
              }}
              title={`≤ ${prefix}${exp.hurdleEntry15.toFixed(2)}`}
            />
          ) : null}
        </div>
        <div
          className={`mt-1 truncate text-lg font-medium ${exp.isBelowHurdle15 ? "text-status-pass" : "text-ink-primary"}`}
        >
          <RollingNumber value={exp.hurdleEntry15} prefix={prefix} decimals={1} />
        </div>
      </div>
      <div className="min-w-0 sm:px-4">
        <div className="font-sans text-xs text-ink-muted">20% 年化安全买点</div>
        <div className="mt-1 truncate text-lg font-medium text-ink-secondary">
          <RollingNumber value={exp.hurdleEntry20} prefix={prefix} decimals={1} />
        </div>
      </div>
      <ImpliedEpsCell exp={exp} prefix={prefix} />
    </div>
  );
}

function BannerHeadline(p: { summary: ValuationScenarioSummary; prefix: string }) {
  const { summary, prefix } = p;
  const zone = ZONE_META[summary.convictionZone];
  const upsideCls =
    summary.upsidePct >= 0
      ? "text-lg font-medium text-status-pass"
      : "text-lg font-medium text-status-fail";
  return (
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div>
        <div className="text-sm text-ink-muted">
          {summary.horizonYears} 年中性目标价 · 概率期望{" "}
          <RollingNumber value={summary.expectedTargetPrice} prefix={prefix} decimals={1} />
        </div>
        <div className="mt-2.5 flex flex-wrap items-baseline gap-4">
          <RollingNumber
            value={summary.base.targetPrice}
            prefix={prefix}
            decimals={1}
            className="text-5xl font-light leading-none tracking-[-0.045em] text-ink-primary"
          />
          <span className="font-sans text-xs text-ink-muted">较参考价</span>
          <RollingNumber
            value={summary.upsidePct}
            suffix="%"
            decimals={1}
            signDisplay="exceptZero"
            className={upsideCls}
          />
          <span className="font-mono text-sm text-ink-secondary tabular-nums">
            CAGR <RollingNumber value={summary.base.cagrPct} suffix="%" decimals={1} />
          </span>
        </div>
      </div>
      <Badge variant={zone.variant} className="px-3.5 py-2 font-mono text-sm tabular-nums">
        <span>赔率</span>
        {summary.riskRewardRatio !== null ? (
          <RollingNumber value={summary.riskRewardRatio} suffix="×" decimals={2} />
        ) : (
          <span>∞</span>
        )}
        <span>· {zone.label}</span>
      </Badge>
    </div>
  );
}

export function LiveOddsBanner(p: {
  thesisId?: string;
  summary: ValuationScenarioSummary;
  trailingEps?: number | null;
  currency?: string;
}) {
  const prefix = currencyPrefix(p.currency);
  const expectations = calculateImpliedExpectations({
    summary: p.summary,
    trailingEps: p.trailingEps,
  });
  return (
    <Card spotlight className="p-6 sm:p-8">
      <BannerHeadline summary={p.summary} prefix={prefix} />
      <OddsRangeTrack
        summary={p.summary}
        hurdle15={expectations.hurdleEntry15}
        belowHurdle={expectations.isBelowHurdle15}
        prefix={prefix}
      />
      <div className="mt-5">
        <ScenarioBreachNotice summary={p.summary} priceLabel="参考价" />
      </div>
      <ExpectationsRow exp={expectations} thesisId={p.thesisId} prefix={prefix} />
    </Card>
  );
}

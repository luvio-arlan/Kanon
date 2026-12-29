"use client";

import {
  calculateImpliedExpectations,
  describeValuationGap,
  formatPct,
  isStarterConviction,
  isUntouchedScenarioSet,
  type MarketQuoteSnapshot,
  resolveThesisCurrency,
  shortCompanyName,
  type ThesisDetail,
  UNSET_SCENARIO_REASON,
  type ValuationCaseResult,
} from "@kanon/core";
import {
  Badge,
  Button,
  buttonVariants,
  formatMoney,
  formatQuotePrice,
  formatTargetPrice,
  Sheet,
} from "@kanon/ui";
import { IconArrowUpRight } from "@tabler/icons-react";
import Link from "next/link";
import { PositionEditorPanel } from "@/features/portfolio";
import { CompanyMark } from "@/shared/components/company/company-mark";
import { LiveQuoteSnapshotPanel, QuickPriceCalibrator } from "./overlays/live-quote-panel";

export interface ThesisPreviewSheetProps {
  thesis: ThesisDetail | null;
  liveQuote?: MarketQuoteSnapshot;
  onClose: () => void;
  onUpdated: (updated: ThesisDetail) => void;
}

function ScenarioRow(p: {
  label: string;
  data: ValuationCaseResult;
  currency: string;
  emphasized?: boolean;
}) {
  const sign = p.data.cagrPct > 0 ? "+" : "";
  const tone =
    p.data.cagrPct >= 15
      ? "text-status-pass"
      : p.data.cagrPct < 0
        ? "text-status-fail"
        : "text-ink-secondary";
  return (
    <div
      className={`grid grid-cols-4 items-center px-2 py-2.5 font-figure text-sm tabular-nums transition-colors duration-150 ease-[var(--ease-kanon)] hover:bg-canvas/55 ${p.emphasized ? "bg-canvas/40" : ""}`}
    >
      <span className="font-sans font-medium text-ink-primary">{p.label}</span>
      <span className="text-ink-secondary">
        {formatMoney(p.data.eps, p.currency)} × {p.data.peMultiple}x
      </span>
      <span className="text-right font-semibold text-ink-primary">
        {formatMoney(p.data.targetPrice, p.currency)}
      </span>
      <span className={`text-right text-xs ${tone}`}>
        {sign}
        {formatPct(p.data.cagrPct)} / 年
      </span>
    </div>
  );
}

const GAP_TONE = { margin: "text-ink-primary", premium: "text-status-warn" } as const;

function ExpectationsStrip({ thesis, currency }: { thesis: ThesisDetail; currency: string }) {
  const exp = calculateImpliedExpectations({ summary: thesis.valuation });
  const gap = describeValuationGap(exp.marginOfSafetyPct);
  const fmt = (v: number | null) => formatTargetPrice(v, currency);
  const cells = [
    gap
      ? { label: gap.label, val: formatPct(gap.magnitudePct), cls: GAP_TONE[gap.kind] }
      : { label: "安全边际", val: "—", cls: "text-ink-muted" },
    { label: "15% 买点", val: fmt(exp.hurdleEntry15), cls: "text-status-pass" },
    { label: "20% 买点", val: fmt(exp.hurdleEntry20), cls: "text-ink-primary" },
  ];
  return (
    <div className="grid grid-cols-3 divide-x divide-hairline rounded-control border border-hairline bg-muted/45 text-center font-figure tabular-nums">
      {cells.map((c) => (
        <div key={c.label} className="px-2.5 py-2.5">
          <div className="font-sans text-xs text-ink-muted">{c.label}</div>
          <div className={`mt-0.5 text-sm font-semibold ${c.cls}`}>{c.val}</div>
        </div>
      ))}
    </div>
  );
}

const HYP_DOT = {
  validated: "bg-status-pass",
  watching: "bg-status-warn",
  warning: "bg-status-fail",
  invalidated: "bg-status-fail",
} as const;

function HypothesesSection({ thesis }: { thesis: ThesisDetail }) {
  if (thesis.hypotheses.length === 0) return null;
  return (
    <div>
      <h3 className="text-sm font-semibold text-ink-primary">核心假设与证伪阈值</h3>
      <div className="mt-3 space-y-2.5">
        {thesis.hypotheses.map((item) => (
          <div
            key={item.id}
            className="kanon-surface-specular rounded-control border border-hairline bg-surface p-3.5"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex min-w-0 items-center gap-2 text-sm font-medium text-ink-primary">
                <span
                  aria-hidden="true"
                  className={`h-1.5 w-1.5 shrink-0 rounded-pill ${HYP_DOT[item.status]}`}
                />
                <span className="truncate">{item.title}</span>
              </span>
              <span className="shrink-0 font-figure text-xs text-ink-secondary tabular-nums">
                {item.threshold}
              </span>
            </div>
            <p className="mt-1 text-xs leading-relaxed text-ink-secondary">{item.note}</p>
          </div>
        ))}
      </div>
    </div>
  );
}

function ScenarioSection({ thesis, currency }: { thesis: ThesisDetail; currency: string }) {
  const { valuation } = thesis;
  const unset = isUntouchedScenarioSet(valuation);
  return (
    <div>
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold text-ink-primary">
          三情景估值赔率表（{thesis.horizonYears} 年）
        </h3>
        {unset ? null : (
          <Badge variant="titanium" className="font-figure tabular-nums">
            期望目标价 {formatMoney(valuation.expectedTargetPrice, currency)}
          </Badge>
        )}
      </div>
      {unset ? (
        <p className="mt-3 border-y border-hairline py-3.5 text-sm text-ink-muted">
          {UNSET_SCENARIO_REASON}，在画布第 4 步填写后显示。
        </p>
      ) : (
        <div className="mt-3 divide-y divide-hairline border-y border-hairline">
          <ScenarioRow label="悲观" data={valuation.bear} currency={currency} />
          <ScenarioRow label="中性" data={valuation.base} currency={currency} emphasized />
          <ScenarioRow label="乐观" data={valuation.bull} currency={currency} />
        </div>
      )}
    </div>
  );
}

function SheetBody(p: {
  thesis: ThesisDetail;
  currency: string;
  liveQuote?: MarketQuoteSnapshot;
  onUpdated: (updated: ThesisDetail) => void;
}) {
  const { thesis, currency, liveQuote, onUpdated } = p;
  return (
    <div className="space-y-5">
      {thesis.convictionSummary.trim() && !isStarterConviction(thesis.convictionSummary) ? (
        <div className="kanon-surface-specular rounded-panel border border-hairline bg-titanium-subtle p-4">
          <div className="text-xs font-medium text-ink-muted">核心投资论点</div>
          <p className="mt-1.5 text-sm leading-relaxed text-ink-primary">
            {thesis.convictionSummary}
          </p>
        </div>
      ) : null}
      <LiveQuoteSnapshotPanel quote={liveQuote} />
      <QuickPriceCalibrator thesis={thesis} onUpdated={onUpdated} />
      <PositionEditorPanel thesis={thesis} onUpdated={onUpdated} />
      <ExpectationsStrip thesis={thesis} currency={currency} />
      <ScenarioSection thesis={thesis} currency={currency} />
      <HypothesesSection thesis={thesis} />
    </div>
  );
}

function SheetFooterActions({ thesis, onClose }: { thesis: ThesisDetail; onClose: () => void }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <Link
        href={`/thesis/${thesis.id}`}
        className={buttonVariants({ variant: "primary", size: "md" })}
      >
        <span>进入五步画布</span>
        <IconArrowUpRight size={15} stroke={1.5} />
      </Link>
      <Button variant="outline" size="md" onClick={onClose}>
        关闭
      </Button>
    </div>
  );
}

export function ThesisPreviewSheet(p: ThesisPreviewSheetProps) {
  const { thesis, liveQuote, onClose, onUpdated } = p;
  const currency = thesis
    ? resolveThesisCurrency({ ticker: thesis.ticker, liveQuoteCurrency: liveQuote?.currency })
    : "USD";
  return (
    <Sheet
      open={thesis !== null}
      onOpenChange={(open) => !open && onClose()}
      icon={thesis ? <CompanyMark ticker={thesis.ticker} size={28} /> : undefined}
      title={thesis ? `${shortCompanyName(thesis.companyName)} · ${thesis.ticker}` : ""}
      subtitle={
        thesis
          ? `${thesis.sectorTag} · 当前参考价 ${formatQuotePrice(thesis.currentPrice, currency)}`
          : ""
      }
      footer={thesis ? <SheetFooterActions thesis={thesis} onClose={onClose} /> : undefined}
    >
      {thesis ? (
        <SheetBody
          thesis={thesis}
          currency={currency}
          liveQuote={liveQuote}
          onUpdated={onUpdated}
        />
      ) : null}
    </Sheet>
  );
}

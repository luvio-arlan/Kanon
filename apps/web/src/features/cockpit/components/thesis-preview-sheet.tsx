"use client";

import {
  calculateImpliedExpectations,
  describeValuationGap,
  isStarterConviction,
  type MarketQuoteSnapshot,
  type ThesisDetail,
  type ValuationCaseResult,
} from "@kanon/core";
import { Badge, Button, buttonVariants, Input, Sheet } from "@kanon/ui";
import { IconArrowUpRight, IconCheck } from "@tabler/icons-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { PositionEditorPanel } from "@/features/portfolio";
import { apiCalibratePriceAnchor } from "../lib/cockpit-api";
import { LiveQuoteSnapshotPanel } from "./overlays/live-quote-panel";

export interface ThesisPreviewSheetProps {
  thesis: ThesisDetail | null;
  liveQuote?: MarketQuoteSnapshot;
  onClose: () => void;
  onUpdated: (updated: ThesisDetail) => void;
}

function ScenarioRow(p: { label: string; data: ValuationCaseResult; emphasized?: boolean }) {
  const sign = p.data.cagrPct > 0 ? "+" : "";
  const tone =
    p.data.cagrPct >= 15
      ? "text-status-pass"
      : p.data.cagrPct < 0
        ? "text-status-fail"
        : "text-ink-secondary";
  return (
    <div
      className={`grid grid-cols-4 items-center px-2 py-2.5 font-mono text-sm tabular-nums transition-colors duration-150 ease-[var(--ease-kanon)] hover:bg-canvas/55 ${p.emphasized ? "bg-canvas/40" : ""}`}
    >
      <span className="font-sans font-medium text-ink-primary">{p.label}</span>
      <span className="text-ink-secondary">
        ${p.data.eps} × {p.data.peMultiple}x
      </span>
      <span className="text-right font-semibold text-ink-primary">
        ${p.data.targetPrice.toFixed(2)}
      </span>
      <span className={`text-right text-xs ${tone}`}>
        {sign}
        {p.data.cagrPct.toFixed(1)}% / 年
      </span>
    </div>
  );
}

function useQuickCalibrate(thesis: ThesisDetail, onUpdated: (updated: ThesisDetail) => void) {
  const [priceText, setPriceText] = useState(String(thesis.currentPrice));
  const [saving, setSaving] = useState(false);

  useEffect(() => setPriceText(String(thesis.currentPrice)), [thesis.currentPrice]);

  const numeric = Number(priceText);
  const canCalibrate =
    !saving && Number.isFinite(numeric) && numeric > 0 && numeric !== thesis.currentPrice;

  async function handleCalibrate() {
    if (!canCalibrate) return;
    setSaving(true);
    const updated = await apiCalibratePriceAnchor(thesis.id, numeric).finally(() =>
      setSaving(false),
    );
    if (updated) onUpdated(updated);
  }
  return { priceText, setPriceText, saving, canCalibrate, handleCalibrate };
}

function QuickPriceCalibrator(p: {
  thesis: ThesisDetail;
  onUpdated: (updated: ThesisDetail) => void;
}) {
  const { priceText, setPriceText, saving, canCalibrate, handleCalibrate } = useQuickCalibrate(
    p.thesis,
    p.onUpdated,
  );

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        void handleCalibrate();
      }}
      className="kanon-surface-specular flex flex-wrap items-center justify-between gap-3 rounded-panel border border-hairline bg-surface p-4"
    >
      <span className="text-xs font-semibold text-ink-primary">快速校准参考价</span>
      <div className="flex items-center gap-2">
        <Input
          type="number"
          inputMode="decimal"
          min={0.01}
          step={0.01}
          value={priceText}
          onChange={(e) => setPriceText(e.target.value)}
          aria-label="校准当前参考价"
          className="h-9 w-24 font-mono text-xs tabular-nums"
        />
        <Button
          type="submit"
          variant="titanium"
          size="sm"
          loading={saving}
          disabled={!canCalibrate}
        >
          {!saving ? <IconCheck size={14} stroke={1.5} /> : null}
          <span>校准</span>
        </Button>
      </div>
    </form>
  );
}

const GAP_TONE = { margin: "text-ink-primary", premium: "text-status-warn" } as const;

function ExpectationsStrip({ thesis }: { thesis: ThesisDetail }) {
  const exp = calculateImpliedExpectations({ summary: thesis.valuation });
  const gap = describeValuationGap(exp.marginOfSafetyPct);
  const cells = [
    { label: gap.label, val: `${gap.magnitudePct.toFixed(1)}%`, cls: GAP_TONE[gap.kind] },
    { label: "15% 买点", val: `$${exp.hurdleEntry15.toFixed(1)}`, cls: "text-status-pass" },
    { label: "20% 买点", val: `$${exp.hurdleEntry20.toFixed(1)}`, cls: "text-ink-primary" },
  ];
  return (
    <div className="grid grid-cols-3 divide-x divide-hairline rounded-control border border-hairline bg-muted/45 text-center font-mono tabular-nums">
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
              <span className="shrink-0 font-mono text-xs text-ink-secondary tabular-nums">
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

function SheetBody(p: {
  thesis: ThesisDetail;
  liveQuote?: MarketQuoteSnapshot;
  onUpdated: (updated: ThesisDetail) => void;
}) {
  const { thesis, liveQuote, onUpdated } = p;
  const { valuation } = thesis;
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
      <ExpectationsStrip thesis={thesis} />
      <div>
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold text-ink-primary">
            三情景估值赔率表（{thesis.horizonYears} 年）
          </h3>
          <Badge variant="titanium" className="font-mono tabular-nums">
            期望目标价 ${valuation.expectedTargetPrice.toFixed(2)}
          </Badge>
        </div>
        <div className="mt-3 divide-y divide-hairline border-y border-hairline">
          <ScenarioRow label="悲观" data={valuation.bear} />
          <ScenarioRow label="中性" data={valuation.base} emphasized />
          <ScenarioRow label="乐观" data={valuation.bull} />
        </div>
      </div>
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
  return (
    <Sheet
      open={thesis !== null}
      onOpenChange={(open) => !open && onClose()}
      title={thesis ? `${thesis.companyName} · ${thesis.ticker}` : ""}
      subtitle={thesis ? `${thesis.sectorTag} · 当前参考价 $${thesis.currentPrice.toFixed(2)}` : ""}
      footer={thesis ? <SheetFooterActions thesis={thesis} onClose={onClose} /> : undefined}
    >
      {thesis ? <SheetBody thesis={thesis} liveQuote={liveQuote} onUpdated={onUpdated} /> : null}
    </Sheet>
  );
}

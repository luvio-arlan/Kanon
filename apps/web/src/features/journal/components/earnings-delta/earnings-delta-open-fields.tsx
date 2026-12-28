"use client";

import type { EarningsDeltaRecord, EarningsFiscalPeriod, EarningsSourceStage } from "@kanon/core";
import { ButtonGroup, ButtonGroupItem, Input, Textarea } from "@kanon/ui";
import {
  FISCAL_PERIODS,
  formatQuarterCode,
  STAGE_LABEL,
  STAGE_ORDER,
  STAGE_RANK,
} from "./earnings-delta-meta";

function QuarterPickerRow(p: {
  fiscalYear: string;
  fiscalPeriod: EarningsFiscalPeriod;
  onFiscalYear: (v: string) => void;
  onFiscalPeriod: (v: EarningsFiscalPeriod) => void;
}) {
  return (
    <div className="flex flex-wrap items-end gap-3">
      <div className="w-28 space-y-1.5">
        <label htmlFor="ed-fy" className="text-xs text-ink-muted">
          财年
        </label>
        <Input
          id="ed-fy"
          type="text"
          inputMode="decimal"
          min={1990}
          max={2100}
          value={p.fiscalYear}
          placeholder="按公司财年"
          onChange={(e) => p.onFiscalYear(e.target.value)}
        />
      </div>
      <div className="space-y-1.5">
        <div className="text-xs text-ink-muted">财季</div>
        <ButtonGroup ariaLabel="财季">
          {FISCAL_PERIODS.map((fp) => (
            <ButtonGroupItem
              key={fp}
              size="sm"
              selected={p.fiscalPeriod === fp}
              onClick={() => p.onFiscalPeriod(fp)}
            >
              {fp}
            </ButtonGroupItem>
          ))}
        </ButtonGroup>
      </div>
    </div>
  );
}

export function QuarterAndStageFields(p: {
  appendTarget?: EarningsDeltaRecord;
  fiscalYear: string;
  fiscalPeriod: EarningsFiscalPeriod;
  stage: EarningsSourceStage;
  onFiscalYear: (v: string) => void;
  onFiscalPeriod: (v: EarningsFiscalPeriod) => void;
  onStage: (v: EarningsSourceStage) => void;
}) {
  const minRank = !p.appendTarget
    ? 1
    : p.appendTarget.status === "signed"
      ? STAGE_RANK[p.appendTarget.latestStage] + 1
      : STAGE_RANK[p.appendTarget.latestStage];
  return (
    <div className="space-y-3">
      {p.appendTarget ? (
        <div className="text-xs font-medium text-ink-secondary">
          追加修订 · {formatQuarterCode(p.appendTarget.fiscalYear, p.appendTarget.fiscalPeriod)}
        </div>
      ) : (
        <QuarterPickerRow
          fiscalYear={p.fiscalYear}
          fiscalPeriod={p.fiscalPeriod}
          onFiscalYear={p.onFiscalYear}
          onFiscalPeriod={p.onFiscalPeriod}
        />
      )}
      <div className="space-y-1.5">
        <div className="text-xs text-ink-muted">披露阶段</div>
        <ButtonGroup ariaLabel="披露阶段">
          {STAGE_ORDER.map((st) => (
            <ButtonGroupItem
              key={st}
              size="sm"
              disabled={STAGE_RANK[st] < minRank}
              selected={p.stage === st}
              onClick={() => p.onStage(st)}
            >
              {STAGE_LABEL[st]}
            </ButtonGroupItem>
          ))}
        </ButtonGroup>
      </div>
    </div>
  );
}

function SourceMetaRow(p: {
  sourceLabel: string;
  nextBaseTarget: string;
  onSourceLabel: (v: string) => void;
  onNextBaseTarget: (v: string) => void;
}) {
  return (
    <div className="grid grid-cols-1 gap-3 @md:grid-cols-3">
      <div className="space-y-1.5 @md:col-span-2">
        <label htmlFor="ed-source" className="text-xs text-ink-muted">
          资料来源
        </label>
        <Input
          id="ed-source"
          value={p.sourceLabel}
          onChange={(e) => p.onSourceLabel(e.target.value)}
          placeholder="例如 FY26 Q4 业绩新闻稿 / 10-Q"
        />
      </div>
      <div className="space-y-1.5">
        <label htmlFor="ed-next-target" className="text-xs text-ink-muted">
          调整后中性目标价（可选）
        </label>
        <Input
          id="ed-next-target"
          type="text"
          inputMode="decimal"
          step="any"
          min="0"
          value={p.nextBaseTarget}
          onChange={(e) => p.onNextBaseTarget(e.target.value)}
          placeholder="留空沿用现值"
        />
      </div>
    </div>
  );
}

export function SourceAndSummaryFields(p: {
  sourceLabel: string;
  nextBaseTarget: string;
  summary: string;
  onSourceLabel: (v: string) => void;
  onNextBaseTarget: (v: string) => void;
  onSummary: (v: string) => void;
}) {
  return (
    <div className="space-y-3">
      <SourceMetaRow
        sourceLabel={p.sourceLabel}
        nextBaseTarget={p.nextBaseTarget}
        onSourceLabel={p.onSourceLabel}
        onNextBaseTarget={p.onNextBaseTarget}
      />
      <div className="space-y-1.5">
        <label htmlFor="ed-summary" className="text-xs text-ink-muted">
          阶段要点
        </label>
        <Textarea
          id="ed-summary"
          value={p.summary}
          onChange={(e) => p.onSummary(e.target.value)}
          placeholder="记录本阶段财报核心变化、一次项或口径差异…"
          className="min-h-[84px]"
        />
      </div>
    </div>
  );
}

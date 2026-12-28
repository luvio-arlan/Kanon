"use client";

import { Badge, Button, formatMoney, Input } from "@kanon/ui";
import { IconRotate2 } from "@tabler/icons-react";
import { TickerTag } from "@/shared/components/company/ticker-tag";
import type {
  IbkrCommitData,
  IbkrPreviewData,
  IbkrReverseBatchData,
} from "../../lib/portfolio-w2-api";

const DISCREPANCY_KIND_LABELS: Record<
  IbkrPreviewData["reconciliation"]["discrepancies"][number]["kind"],
  string
> = {
  cash: "现金差异",
  position: "持仓差异",
  fee: "手续费差异",
  replay: "账本重放",
  fx: "汇率缺失",
  missing_benchmark: "缺少基准",
};

function SummaryCell(p: { label: string; value: string }) {
  return (
    <div className="min-w-0 bg-surface px-3.5 py-3">
      <div className="text-xs text-ink-muted">{p.label}</div>
      <div className="mt-1 font-figure text-sm font-semibold text-ink-primary tabular-nums">
        {p.value}
      </div>
    </div>
  );
}

export function IbkrPreviewSummary({ preview }: { preview: IbkrPreviewData }) {
  const { reconciliation } = preview;
  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-semibold text-ink-muted">试算对账结果</span>
        <div className="flex items-center gap-2">
          <Badge variant={reconciliation.reconciled ? "pass" : "warn"}>
            {reconciliation.reconciled ? "已对账" : "未对账"}
          </Badge>
          {!reconciliation.replayOk ? <Badge variant="fail">账本重放异常</Badge> : null}
        </div>
      </div>
      <div className="grid grid-cols-3 gap-px overflow-hidden rounded-panel border border-hairline bg-hairline">
        <SummaryCell label="新增成交数" value={String(reconciliation.newTrades.length)} />
        <SummaryCell label="重复跳过" value={String(reconciliation.duplicateRefs.length)} />
        <SummaryCell label="缺失汇率成交" value={String(reconciliation.missingFxTrades.length)} />
      </div>
      {!reconciliation.reconciled && reconciliation.discrepancies.length > 0 ? (
        <div className="divide-y divide-hairline border-y border-hairline text-xs">
          {reconciliation.discrepancies.map((d, idx) => (
            <div
              key={`${d.kind}-${d.ticker ?? idx}`}
              className="flex items-start justify-between gap-3 py-2"
            >
              <div className="min-w-0 text-ink-secondary">
                {d.ticker ? (
                  <TickerTag ticker={d.ticker} size={20} className="mr-2 align-middle" />
                ) : null}
                <span>{d.message}</span>
              </div>
              <Badge variant="warn">{DISCREPANCY_KIND_LABELS[d.kind]}</Badge>
            </div>
          ))}
        </div>
      ) : null}
    </section>
  );
}

export function IbkrCommitSummary({
  commit,
  baseCurrency,
}: {
  commit: IbkrCommitData;
  baseCurrency: string;
}) {
  return (
    <section className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-semibold text-ink-muted">最近导入批次</span>
        <Badge variant="pass">已写入账本</Badge>
      </div>
      <div className="grid grid-cols-3 gap-px overflow-hidden rounded-panel border border-hairline bg-hairline">
        <SummaryCell label="批次编号" value={commit.importBatchId} />
        <SummaryCell label="写入笔数" value={String(commit.inserted)} />
        <SummaryCell label="更新后现金" value={formatMoney(commit.cashBalance, baseCurrency)} />
      </div>
    </section>
  );
}

export function IbkrReverseSection(p: {
  batchId: string;
  reversing: boolean;
  disabled: boolean;
  reversed: IbkrReverseBatchData | null;
  baseCurrency: string;
  onBatchIdChange: (v: string) => void;
  onReverse: () => void;
}) {
  return (
    <section className="space-y-2.5 border-t border-hairline pt-4">
      <div className="text-sm font-semibold text-ink-primary">撤销一批导入</div>
      <div className="flex flex-wrap items-center gap-2">
        <Input
          value={p.batchId}
          onChange={(e) => p.onBatchIdChange(e.target.value)}
          aria-label="输入或自动带入导入批次号"
          placeholder="导入批次号"
          className="min-w-[200px] flex-1"
        />
        <Button
          variant="outline"
          size="md"
          disabled={p.disabled || p.reversing}
          onClick={p.onReverse}
        >
          <IconRotate2 size={14} stroke={1.5} />
          <span>{p.reversing ? "冲销中…" : "整批冲销"}</span>
        </Button>
      </div>
      {p.reversed ? (
        <div className="flex flex-wrap items-center justify-between gap-2 border-y border-hairline py-2.5 font-figure text-xs text-ink-secondary tabular-nums">
          <span>
            已冲销批次 {p.reversed.importBatchId}（{p.reversed.reversed} 笔）
          </span>
          <span className="font-semibold text-ink-primary">
            当前现金 {formatMoney(p.reversed.cashBalance, p.baseCurrency)}
          </span>
        </div>
      ) : null}
    </section>
  );
}

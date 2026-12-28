"use client";

import { resolveThesisCurrency } from "@kanon/core";
import { Badge, Button, formatQuotePrice } from "@kanon/ui";
import { IconFileDiff, IconPlus, IconX } from "@tabler/icons-react";
import type { PanelMode } from "./use-earnings-delta-state";

export function EarningsDeltaHeader(p: {
  ticker: string;
  livePrice?: number | null;
  mode: PanelMode;
  hasDeltas: boolean;
  onNewQuarter: () => void;
  onClose?: () => void;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-hairline pb-4">
      <div className="flex flex-wrap items-center gap-2.5">
        <IconFileDiff size={16} stroke={1.5} className="text-ink-muted" />
        <h2 className="text-sm font-semibold text-ink-primary">财报更新变更单</h2>
        <Badge variant="mono">{p.ticker}</Badge>
        {p.livePrice != null && Number.isFinite(p.livePrice) ? (
          <span className="font-figure text-xs text-ink-muted tabular-nums">
            现价 {formatQuotePrice(p.livePrice, resolveThesisCurrency({ ticker: p.ticker }))}
          </span>
        ) : null}
      </div>
      <div className="flex items-center gap-2">
        {p.hasDeltas && p.mode !== "create" ? (
          <Button variant="outline" size="xs" onClick={p.onNewQuarter}>
            <IconPlus size={14} stroke={1.5} />
            <span>新建季度</span>
          </Button>
        ) : null}
        {p.onClose ? (
          <Button variant="ghost" size="icon-sm" onClick={p.onClose} aria-label="关闭财报变更单">
            <IconX size={15} stroke={1.5} />
          </Button>
        ) : null}
      </div>
    </div>
  );
}

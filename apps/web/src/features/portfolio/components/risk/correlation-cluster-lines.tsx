"use client";

import type { CorrelationCluster } from "@kanon/core";
import { formatPct } from "@kanon/core";
import { Badge } from "@kanon/ui";

export function CorrelationClusterLines({
  clusters,
  capPct,
}: {
  clusters: readonly CorrelationCluster[];
  capPct: number;
}) {
  const multi = clusters.filter((c) => c.tickers.length >= 2);
  if (multi.length === 0) return null;
  return (
    <div className="space-y-1.5">
      <div className="text-xs font-medium text-ink-muted tabular-nums">
        相关性共振聚类（阈值 ρ ≥ 0.65，上限 {capPct}%）
      </div>
      <div className="kanon-surface-specular divide-y divide-hairline overflow-hidden rounded-panel border border-hairline bg-surface">
        {multi.map((c) => (
          <div
            key={c.id}
            className="flex flex-wrap items-center justify-between gap-2 px-4 py-2 text-xs transition-colors duration-150 ease-[var(--ease-kanon)] hover:bg-canvas/45"
          >
            <span className="font-mono font-medium text-ink-primary">{c.tickers.join(" · ")}</span>
            <div className="flex items-center gap-2 font-figure tabular-nums">
              <span className="text-ink-muted">ρ={c.avgIntraCorr.toFixed(2)}</span>
              <span className="text-ink-primary">{formatPct(c.combinedWeightPct)}</span>
              {c.exceedsCap ? <Badge variant="warn">超限</Badge> : null}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

"use client";

import type { DisciplineEntry, EmotionState, TradeAction } from "@kanon/core";
import { formatPct } from "@kanon/core";
import { Badge, Card } from "@kanon/ui";
import { IconCheck } from "@tabler/icons-react";

const ACTION_META: Record<TradeAction, { label: string; variant: "pass" | "warn" | "titanium" }> = {
  buy: { label: "首次建仓", variant: "pass" },
  add: { label: "分批加仓", variant: "pass" },
  hold: { label: "耐心持有", variant: "titanium" },
  trim: { label: "纪律减仓", variant: "warn" },
  pass: { label: "放弃观望", variant: "titanium" },
};

const EMOTION_LABEL: Record<EmotionState, string> = {
  calm: "冷静理性",
  hesitant: "犹豫观望",
  fomo: "追高焦虑",
  fearful: "恐慌承压",
};

function TimelineRow({ entry, currentPrice }: { entry: DisciplineEntry; currentPrice: number }) {
  const emotionWarn = entry.emotion === "fomo" || entry.emotion === "fearful";
  const deltaPct =
    entry.priceAnchor > 0 ? ((currentPrice - entry.priceAnchor) / entry.priceAnchor) * 100 : null;
  const deltaSign = deltaPct !== null && deltaPct > 0 ? "+" : "";
  const actionMeta = ACTION_META[entry.action];

  return (
    <article className="-mx-6 px-6 py-4 transition-colors duration-150 ease-[var(--ease-kanon)] hover:bg-canvas/45">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex flex-wrap items-center gap-2.5">
          <Badge variant={actionMeta.variant}>{actionMeta.label}</Badge>
          <span className="font-mono font-medium text-ink-primary tabular-nums">
            ${entry.priceAnchor.toFixed(2)}
          </span>
          {deltaPct !== null && Math.abs(deltaPct) >= 0.1 ? (
            <span
              className={`font-mono tabular-nums ${deltaPct >= 0 ? "text-status-pass" : "text-status-fail"}`}
            >
              ({deltaSign}
              {formatPct(deltaPct)})
            </span>
          ) : null}
          <span aria-hidden="true" className="text-ink-muted">
            ·
          </span>
          <span className={emotionWarn ? "text-status-warn" : "text-ink-secondary"}>
            {EMOTION_LABEL[entry.emotion]}
          </span>
          {entry.noLeverageConfirmed ? (
            <span className="inline-flex items-center gap-1 text-ink-muted">
              <IconCheck size={13} stroke={1.5} />
              零杠杆
            </span>
          ) : null}
        </div>
        <time className="font-mono text-ink-muted tabular-nums">
          {entry.createdAt.slice(0, 10)}
        </time>
      </div>
      <p className="mt-2 text-sm leading-relaxed text-ink-primary">
        <span className="text-ink-muted">离场条件：</span>
        {entry.exitRule}
      </p>
      {entry.note ? (
        <p className="mt-1 text-xs leading-relaxed text-ink-secondary">{entry.note}</p>
      ) : null}
    </article>
  );
}

export function DisciplineTimeline({
  entries,
  currentPrice,
}: {
  entries: readonly DisciplineEntry[];
  currentPrice: number;
}) {
  if (entries.length === 0) {
    return (
      <Card className="p-8 text-center">
        <p className="text-sm text-ink-secondary">
          暂无交易复盘留痕。每次仓位调整前请确认零杠杆约束与预设离场条件。
        </p>
      </Card>
    );
  }

  return (
    <Card className="px-6 py-4">
      <div className="divide-y divide-hairline">
        {entries.map((entry) => (
          <TimelineRow key={entry.id} entry={entry} currentPrice={currentPrice} />
        ))}
      </div>
    </Card>
  );
}

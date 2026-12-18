"use client";

import { formatOdds, type ThesisDetail, type ThesisSummary } from "@kanon/core";
import { ActionMenu, type ActionMenuItem, cn, Tooltip } from "@kanon/ui";
import {
  IconChevronDown,
  IconFocus2,
  IconSearch,
  IconSettings,
  IconTrendingUp,
} from "@tabler/icons-react";
import { useRouter } from "next/navigation";

function SwitcherTrigger({
  thesis,
  livePrice,
  collapsed,
}: {
  thesis: ThesisDetail;
  livePrice?: number;
  collapsed: boolean;
}) {
  if (collapsed) return <span>{thesis.ticker.slice(0, 3)}</span>;
  const displayPrice =
    livePrice !== undefined && Number.isFinite(livePrice) && livePrice > 0
      ? livePrice
      : thesis.currentPrice;
  return (
    <span className="flex min-w-0 flex-1 items-center justify-between gap-2">
      <span className="min-w-0">
        <span className="block truncate text-base font-semibold text-ink-primary">
          {thesis.companyName}
        </span>
        <span className="mt-0.5 block font-mono text-xs text-ink-muted tabular-nums">
          {thesis.ticker} · ${displayPrice.toFixed(1)}
        </span>
      </span>
      <IconChevronDown
        size={15}
        stroke={1.5}
        className="kanon-chevron shrink-0 text-ink-muted transition-transform duration-150 ease-[var(--ease-kanon)]"
      />
    </span>
  );
}

export function CompanySwitcherTile(p: {
  thesis: ThesisDetail;
  livePrice?: number;
  allTheses: readonly ThesisSummary[];
  collapsed: boolean;
  onBeforeSwitch?: () => Promise<void>;
}) {
  const router = useRouter();
  const items: ActionMenuItem[] = p.allTheses.map((item) => ({
    id: item.id,
    label: `${item.companyName} (${item.ticker})`,
    shortcut: formatOdds(item.riskRewardRatio),
    selected: item.id === p.thesis.id,
    icon: <IconTrendingUp size={15} stroke={1.5} />,
    onSelect: () => {
      if (item.id === p.thesis.id) return;
      if (p.onBeforeSwitch) {
        void p.onBeforeSwitch().finally(() => router.push(`/thesis/${item.id}`));
      } else {
        router.push(`/thesis/${item.id}`);
      }
    },
  }));

  return (
    <div className={p.collapsed ? "px-2" : "px-3"}>
      <ActionMenu
        ariaLabel="切换研究标的"
        placement="bottom start"
        items={items}
        triggerClassName={cn(
          p.collapsed
            ? "h-10 w-10 justify-center px-0 font-mono text-xs font-semibold"
            : "kanon-surface-specular h-auto w-full justify-between rounded-control bg-surface px-3 py-2.5 text-left shadow-card",
        )}
        trigger={
          <SwitcherTrigger thesis={p.thesis} livePrice={p.livePrice} collapsed={p.collapsed} />
        }
      />
    </div>
  );
}

export function ResearchUtilityBar(p: {
  onOpenCommand: () => void;
  onToggleFocus: () => void;
  onOpenSettings: () => void;
}) {
  const btnCls =
    "flex h-9 flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-control border border-hairline bg-surface text-xs font-medium text-ink-secondary shadow-button transition-[border-color,background-color,color,box-shadow] duration-150 ease-[var(--ease-kanon)] hover:border-strong hover:bg-muted/50 hover:text-ink-primary focus-visible:outline-none focus-visible:ring-[1.5px] focus-visible:ring-accent-coral/70";

  return (
    <div className="flex items-center gap-1.5">
      <Tooltip content="快捷检索 (⌘K)">
        <button type="button" onClick={p.onOpenCommand} className={btnCls}>
          <IconSearch size={15} stroke={1.5} />
          <span>检索</span>
        </button>
      </Tooltip>
      <Tooltip content="专注阅读 (F)">
        <button type="button" onClick={p.onToggleFocus} className={btnCls}>
          <IconFocus2 size={15} stroke={1.5} />
          <span>专注</span>
        </button>
      </Tooltip>
      <Tooltip content="工作台设置与归档">
        <button type="button" onClick={p.onOpenSettings} className={btnCls}>
          <IconSettings size={15} stroke={1.5} />
          <span>设置</span>
        </button>
      </Tooltip>
    </div>
  );
}

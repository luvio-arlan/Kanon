"use client";

import {
  formatOdds,
  resolveThesisCurrency,
  type ThesisDetail,
  type ThesisSummary,
} from "@kanon/core";
import { ActionMenu, type ActionMenuItem, cn, formatQuotePrice } from "@kanon/ui";
import { IconChevronDown } from "@tabler/icons-react";
import { useRouter } from "next/navigation";
import { CompanyMark } from "@/shared/components/company/company-mark";

function SwitcherTrigger({
  thesis,
  livePrice,
  collapsed,
}: {
  thesis: ThesisDetail;
  livePrice?: number;
  collapsed: boolean;
}) {
  if (collapsed) return <CompanyMark ticker={thesis.ticker} size={36} />;
  const displayPrice =
    livePrice !== undefined && Number.isFinite(livePrice) && livePrice > 0
      ? livePrice
      : thesis.currentPrice;
  return (
    <span className="flex min-w-0 flex-1 items-center gap-3">
      <CompanyMark ticker={thesis.ticker} size={40} />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-base font-semibold text-ink-primary">
          {thesis.companyName}
        </span>
        <span className="mt-0.5 block font-figure text-xs text-ink-muted tabular-nums">
          {thesis.ticker} ·{" "}
          {formatQuotePrice(displayPrice, resolveThesisCurrency({ ticker: thesis.ticker }))}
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
    icon: <CompanyMark ticker={item.ticker} size={22} />,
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
            ? "h-11 w-11 justify-center border-transparent bg-transparent px-0 shadow-none"
            : "h-auto w-full justify-between rounded-card border-hairline bg-surface/70 px-3 py-3 text-left shadow-card hover:bg-surface",
        )}
        trigger={
          <SwitcherTrigger thesis={p.thesis} livePrice={p.livePrice} collapsed={p.collapsed} />
        }
      />
    </div>
  );
}

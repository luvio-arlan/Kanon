"use client";

import { formatOdds, shortCompanyName, type ThesisDetail, type ThesisSummary } from "@kanon/core";
import { ActionMenu, type ActionMenuItem, cn } from "@kanon/ui";
import { IconChevronDown } from "@tabler/icons-react";
import { useRouter } from "next/navigation";
import { CompanyMark } from "@/shared/components/company/company-mark";

function SwitcherTrigger({ thesis, collapsed }: { thesis: ThesisDetail; collapsed: boolean }) {
  if (collapsed) return <CompanyMark ticker={thesis.ticker} size={36} />;
  return (
    <span className="flex min-w-0 flex-1 items-center gap-3">
      <CompanyMark ticker={thesis.ticker} size={36} />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-base font-semibold leading-tight text-ink-primary">
          {shortCompanyName(thesis.companyName)}
        </span>
        <span className="mt-1 block truncate font-figure text-xs leading-tight text-ink-muted tabular-nums">
          {thesis.ticker} · {thesis.sectorTag}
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
            : "h-auto w-full justify-between rounded-panel border-transparent bg-transparent px-3 py-2.5 text-left shadow-none hover:bg-surface/70",
        )}
        trigger={<SwitcherTrigger thesis={p.thesis} collapsed={p.collapsed} />}
      />
    </div>
  );
}

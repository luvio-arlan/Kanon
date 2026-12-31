"use client";

import { formatSummaryOdds, shortCompanyName, type ThesisDetail } from "@kanon/core";
import { SidebarNavItem, SidebarSection } from "@kanon/ui";
import {
  IconActivityHeartbeat,
  IconFlask,
  IconRefresh,
  IconScale,
  IconWallet,
} from "@tabler/icons-react";
import { useRouter } from "next/navigation";
import { CompanyMark } from "@/shared/components/company/company-mark";

export function QuickThesesNav(p: {
  theses: readonly ThesisDetail[];
  collapsed: boolean;
  onCloseMobile: () => void;
}) {
  const router = useRouter();
  const active = p.theses.filter((t) => t.status !== "archived_veto").slice(0, 6);
  if (p.collapsed || active.length === 0) return null;
  return (
    <SidebarSection title="研究档案" collapsed={false}>
      {active.map((t) => {
        return (
          <SidebarNavItem
            key={t.id}
            label={shortCompanyName(t.companyName)}
            icon={<CompanyMark ticker={t.ticker} size={24} />}
            badge={formatSummaryOdds(t.valuation, { explainMissing: true })}
            onClick={() => {
              p.onCloseMobile();
              router.push(`/thesis/${t.id}`);
            }}
          />
        );
      })}
    </SidebarSection>
  );
}

function StrategyLabNavItem(p: { collapsed: boolean; onCloseMobile: () => void }) {
  const router = useRouter();
  return (
    <SidebarNavItem
      label="策略实验室"
      icon={<IconFlask size={17} stroke={1.5} />}
      collapsed={p.collapsed}
      onClick={() => {
        p.onCloseMobile();
        router.push("/lab");
      }}
    />
  );
}

export function CockpitToolsNav(p: {
  refreshingPrices: boolean;
  collapsed: boolean;
  onCloseMobile: () => void;
  onRefreshPrices: () => void;
  onOpenStressTest: () => void;
  onOpenCalibration: () => void;
  onOpenLedger?: () => void;
}) {
  const spin = p.refreshingPrices ? "animate-spin" : undefined;
  const closeThen = (open: () => void) => () => {
    p.onCloseMobile();
    open();
  };
  return (
    <SidebarSection title="组合风控" collapsed={p.collapsed}>
      {p.onOpenLedger ? (
        <SidebarNavItem
          label="实盘零杠杆账本"
          icon={<IconWallet size={17} stroke={1.5} />}
          collapsed={p.collapsed}
          onClick={() => {
            p.onCloseMobile();
            p.onOpenLedger?.();
          }}
        />
      ) : null}
      <SidebarNavItem
        label="组合压力测试"
        icon={<IconActivityHeartbeat size={17} stroke={1.5} />}
        collapsed={p.collapsed}
        onClick={closeThen(p.onOpenStressTest)}
      />
      <SidebarNavItem
        label="组合校准与周报"
        icon={<IconScale size={17} stroke={1.5} />}
        collapsed={p.collapsed}
        onClick={closeThen(p.onOpenCalibration)}
      />
      <StrategyLabNavItem collapsed={p.collapsed} onCloseMobile={p.onCloseMobile} />
      <SidebarNavItem
        label={p.refreshingPrices ? "正在校准参考价…" : "批量校准参考价"}
        icon={<IconRefresh size={17} stroke={1.5} className={spin} />}
        collapsed={p.collapsed}
        onClick={closeThen(p.onRefreshPrices)}
      />
    </SidebarSection>
  );
}

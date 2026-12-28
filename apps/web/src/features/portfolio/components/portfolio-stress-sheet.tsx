"use client";

import { calculatePortfolioStress, formatWeightPct, type ThesisDetail } from "@kanon/core";
import { Button, KANON_LENS_VARIANTS, SegmentedTabs, Sheet, segmentedPanelProps } from "@kanon/ui";
import { IconAlertTriangle } from "@tabler/icons-react";
import { motion } from "framer-motion";
import { useMemo, useState } from "react";
import { IbkrImportPanel } from "./ibkr/ibkr-import-panel";
import { SizingLadderRow, StressKpiStrip, StressScenarioRow } from "./portfolio-stress-sections";
import { RebalancePreviewPanel } from "./risk/rebalance-preview-panel";
import { RiskDecompositionSection } from "./risk/risk-decomposition-section";

export interface PortfolioStressSheetProps {
  open: boolean;
  theses: readonly ThesisDetail[];
  onOpenChange: (open: boolean) => void;
  onInspectThesis: (thesis: ThesisDetail) => void;
}

type PortfolioSheetTab = "stress" | "rebalance" | "ibkr";

const PORTFOLIO_SHEET_TABS = [
  { id: "stress", label: "风险与压力" },
  { id: "rebalance", label: "调仓预演" },
  { id: "ibkr", label: "IBKR 导入" },
] as const;

function StressSheetFooter({
  hasBearAlert,
  onClose,
}: {
  hasBearAlert: boolean;
  onClose: () => void;
}) {
  return (
    <div className="flex items-center justify-between gap-3">
      <div className="flex items-center gap-1.5 text-xs text-ink-secondary">
        {hasBearAlert ? (
          <>
            <IconAlertTriangle size={14} stroke={1.5} className="text-status-warn" />
            <span>共振熊市情景下组合回撤超过 15%</span>
          </>
        ) : null}
      </div>
      <Button variant="outline" size="sm" onClick={onClose}>
        关闭
      </Button>
    </div>
  );
}

function StressSheetBody({
  open,
  report,
  onInspectId,
}: {
  open: boolean;
  report: ReturnType<typeof calculatePortfolioStress>;
  onInspectId: (id: string) => void;
}) {
  return (
    <div className="space-y-6">
      <StressKpiStrip report={report} />
      <RiskDecompositionSection open={open} />
      <section className="space-y-2.5">
        <h3 className="text-xs font-semibold text-ink-muted">情景压力测试</h3>
        <div className="grid grid-cols-1 gap-3 @3xl:grid-cols-2">
          {report.scenarios.map((scenario) => (
            <StressScenarioRow key={scenario.id} scenario={scenario} />
          ))}
        </div>
      </section>
      <section className="space-y-2.5">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-semibold text-ink-muted">资金配置阶梯</h3>
          {report.topSectorName ? (
            <span className="font-figure text-xs text-ink-muted tabular-nums">
              第一赛道：{report.topSectorName} ({formatWeightPct(report.topSectorWeightPct)})
            </span>
          ) : null}
        </div>
        <div className="kanon-surface-specular divide-y divide-hairline rounded-panel border border-hairline bg-surface px-4 py-2">
          {report.sizingRows.length > 0 ? (
            report.sizingRows.map((row) => (
              <SizingLadderRow key={row.id} row={row} onInspect={() => onInspectId(row.id)} />
            ))
          ) : (
            <div className="py-6 text-center text-xs text-ink-muted">暂无持仓标的</div>
          )}
        </div>
      </section>
    </div>
  );
}

export function PortfolioStressSheet(p: PortfolioStressSheetProps) {
  const [tab, setTab] = useState<PortfolioSheetTab>("stress");
  const report = useMemo(() => calculatePortfolioStress(p.theses), [p.theses]);
  const handleInspect = (id: string) => {
    const found = p.theses.find((t) => t.id === id);
    if (!found) return;
    p.onOpenChange(false);
    p.onInspectThesis(found);
  };
  return (
    <Sheet
      open={p.open}
      onOpenChange={p.onOpenChange}
      size="lg"
      title="组合压力测试"
      footer={
        <StressSheetFooter
          hasBearAlert={tab === "stress" && report.weightedBearImpactPct <= -15}
          onClose={() => p.onOpenChange(false)}
        />
      }
    >
      <div className="space-y-5">
        <SegmentedTabs
          ariaLabel="组合分析"
          layoutId="portfolio-stress-sheet-tabs"
          value={tab}
          onChange={setTab}
          items={PORTFOLIO_SHEET_TABS}
        />
        <motion.div
          {...segmentedPanelProps("portfolio-stress-sheet-tabs", tab)}
          key={tab}
          variants={KANON_LENS_VARIANTS}
          initial="enter"
          animate="center"
          className="min-h-[280px]"
        >
          {tab === "stress" ? (
            <StressSheetBody open={p.open} report={report} onInspectId={handleInspect} />
          ) : tab === "rebalance" ? (
            <RebalancePreviewPanel open={p.open} theses={p.theses} />
          ) : (
            <IbkrImportPanel open={p.open} />
          )}
        </motion.div>
      </div>
    </Sheet>
  );
}

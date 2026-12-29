"use client";

import type { BacktestRunSummary } from "@kanon/core";
import { Button, cn } from "@kanon/ui";
import dynamic from "next/dynamic";
import { BackToCockpit } from "@/shared/components/back-to-cockpit";
import { ThemeOrbButton } from "@/shared/components/theme-orb-button";
import { useStrategyLab } from "../lib/use-strategy-lab";
import { HonestyPanel } from "./honesty-panel";
import { LabConfigPanel } from "./lab-config-panel";
import { LabRoom } from "./lab-room";
import { RunHistory } from "./run-history";

const LAB_OUTPUTS = [
  { title: "和买入持有比", note: "净值、最大回撤、波动率与成本逐项对照" },
  { title: "换一段时间还成立吗", note: "单独给出样本外的结果" },
  { title: "是不是碰巧", note: "计入试验次数，估算过拟合概率" },
] as const;

function LabEmptyState() {
  return (
    <div className="mx-auto flex min-h-[min(560px,70dvh)] max-w-xl flex-col justify-center py-10">
      <h2 className="text-2xl font-semibold tracking-[-0.02em] text-ink-primary">
        配置策略后运行回测
      </h2>
      <p className="mt-2 text-sm text-ink-muted">结果回答三个问题。</p>
      <ol className="mt-8 space-y-6">
        {LAB_OUTPUTS.map((item, index) => (
          <li key={item.title} data-voice={index + 2} className="flex items-start gap-4">
            <span className="flex size-9 shrink-0 items-center justify-center rounded-control bg-voice-soft font-figure font-semibold text-voice">
              {index + 1}
            </span>
            <span className="space-y-0.5">
              <span className="block font-medium text-ink-primary">{item.title}</span>
              <span className="block text-sm text-ink-secondary">{item.note}</span>
            </span>
          </li>
        ))}
      </ol>
    </div>
  );
}

function LabResultsSkeleton() {
  return (
    <div aria-busy="true" className="space-y-4">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <div key={i} className="kanon-shimmer h-[92px] rounded-card border border-hairline" />
        ))}
      </div>
      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_300px]">
        <div className="kanon-shimmer h-[340px] rounded-card border border-hairline" />
        <div className="kanon-shimmer h-[340px] rounded-card border border-hairline" />
      </div>
    </div>
  );
}

const LabResults = dynamic(() => import("./lab-results").then((m) => m.LabResults), {
  ssr: false,
  loading: () => <LabResultsSkeleton />,
});

function LabHeading(p: { experimentId: string | null; onNewExperiment: () => void }) {
  return (
    <div className="flex h-8 items-center justify-between gap-3">
      <h1 className="text-lg font-semibold tracking-[-0.015em] text-ink-primary">策略实验室</h1>
      {p.experimentId ? (
        <Button variant="outline" size="sm" onClick={p.onNewExperiment}>
          新实验
        </Button>
      ) : null}
    </div>
  );
}

function LabSidebar({ lab }: { lab: ReturnType<typeof useStrategyLab> }) {
  const { state } = lab;
  return (
    <aside className="flex min-w-0 shrink-0 flex-col lg:h-full lg:w-80">
      <div className="flex h-14 shrink-0 items-center justify-between px-4 lg:pb-1 lg:pl-5 lg:pt-5">
        <BackToCockpit />
        <ThemeOrbButton />
      </div>
      <div className="kanon-scroll-quiet min-h-0 flex-1 space-y-5 overflow-y-auto px-4 pb-6 pt-3">
        <LabHeading
          experimentId={state.pending ? null : state.experimentId}
          onNewExperiment={lab.newExperiment}
        />
        <fieldset disabled={state.pending} className="min-w-0 space-y-5">
          <LabConfigPanel
            config={state.config}
            pending={state.pending}
            error={state.error}
            onConfig={lab.patchConfig}
            onStrategy={lab.patchStrategy}
            onKind={lab.selectKind}
            onRun={lab.submit}
          />
          <RunHistory runs={state.runs} activeId={state.run?.id ?? null} onOpen={lab.openRun} />
        </fieldset>
      </div>
    </aside>
  );
}

export function StrategyLabPage(p: { initialRuns: BacktestRunSummary[]; initialTicker: string }) {
  const lab = useStrategyLab({ runs: p.initialRuns, ticker: p.initialTicker });
  const { state } = lab;
  return (
    <LabRoom sidebar={<LabSidebar lab={lab} />}>
      <div
        className={cn(
          "min-w-0 space-y-5 p-5 transition-opacity duration-200 ease-[var(--ease-kanon)] lg:p-8",
          state.pending && state.run ? "pointer-events-none opacity-60" : "",
        )}
        aria-live="polite"
      >
        {state.run ? (
          <>
            <LabResults run={state.run} />
            <HonestyPanel run={state.run} />
          </>
        ) : state.pending ? (
          <LabResultsSkeleton />
        ) : (
          <LabEmptyState />
        )}
      </div>
    </LabRoom>
  );
}

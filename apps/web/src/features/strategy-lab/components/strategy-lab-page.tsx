"use client";

import type { BacktestRunSummary } from "@kanon/core";
import { Button, buttonVariants, cn } from "@kanon/ui";
import { IconArrowLeft } from "@tabler/icons-react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useEffect, useState } from "react";
import { ThemeOrbButton } from "@/shared/components/theme-orb-button";
import { resolveCockpitHref } from "@/shared/lib/cockpit-return";
import { STRATEGY_TABS } from "../lib/lab-defaults";
import { useStrategyLab } from "../lib/use-strategy-lab";
import { HonestyPanel } from "./honesty-panel";
import { LabConfigPanel } from "./lab-config-panel";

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

const KIND_LABEL = new Map<string, string>(STRATEGY_TABS.map((t) => [t.id, t.label]));

function RunHistory(p: {
  runs: readonly BacktestRunSummary[];
  activeId: string | null;
  onOpen: (id: string) => void;
}) {
  if (p.runs.length === 0) return null;
  return (
    <div className="kanon-scroll-thin max-h-64 space-y-0.5 overflow-y-auto border-t border-hairline pt-3">
      {p.runs.slice(0, 12).map((r) => {
        const active = r.id === p.activeId;
        return (
          <button
            key={r.id}
            type="button"
            onClick={() => p.onOpen(r.id)}
            className={cn(
              "flex w-full cursor-pointer items-center justify-between gap-3 rounded-control border px-3 py-2 text-left text-sm transition-[color,background-color,border-color,box-shadow,opacity,transform] duration-150 ease-[var(--ease-kanon)]",
              active
                ? "border-hairline bg-muted/85 text-ink-primary shadow-button"
                : "border-transparent text-ink-secondary hover:bg-muted/55 hover:text-ink-primary",
            )}
          >
            <span className="flex min-w-0 items-center gap-2 truncate">
              <span
                className={cn(
                  "h-1.5 w-1.5 shrink-0 rounded-pill",
                  active ? "bg-accent-coral" : "bg-transparent",
                )}
              />
              <span className="truncate">
                <span className="font-mono font-medium">{r.ticker}</span> ·{" "}
                {KIND_LABEL.get(r.strategyKind) ?? r.strategyKind}
              </span>
            </span>
            <span className="font-figure text-xs tabular-nums text-ink-muted">
              {r.sharpe === null ? "—" : r.sharpe.toFixed(2)}
            </span>
          </button>
        );
      })}
    </div>
  );
}

function LabHeader(p: { experimentId: string | null; onNewExperiment: () => void }) {
  const [cockpitHref, setCockpitHref] = useState("/");
  useEffect(() => setCockpitHref(resolveCockpitHref()), []);
  return (
    <header className="sticky top-0 z-10 flex h-14 items-center justify-between gap-4 bg-canvas px-4 lg:px-5">
      <div className="flex items-center gap-3">
        <Link
          href={cockpitHref}
          className={cn("group", buttonVariants({ variant: "outline", size: "sm" }))}
        >
          <IconArrowLeft
            size={16}
            stroke={1.5}
            className="transition-transform duration-150 ease-[var(--ease-kanon)] group-hover:-translate-x-0.5"
          />
          <span>工作台</span>
        </Link>
        <h1 className="text-base font-semibold tracking-[-0.015em] text-ink-primary">策略实验室</h1>
      </div>
      <div className="flex items-center gap-2">
        {p.experimentId ? (
          <Button variant="outline" size="sm" onClick={p.onNewExperiment}>
            新实验
          </Button>
        ) : null}
        <ThemeOrbButton />
      </div>
    </header>
  );
}

export function StrategyLabPage(p: { initialRuns: BacktestRunSummary[]; initialTicker: string }) {
  const lab = useStrategyLab({ runs: p.initialRuns, ticker: p.initialTicker });
  const { state } = lab;
  return (
    <div className="kanon-workbench min-h-dvh text-ink-primary">
      <LabHeader
        experimentId={state.pending ? null : state.experimentId}
        onNewExperiment={lab.newExperiment}
      />
      <main className="grid w-full gap-5 px-4 pb-4 lg:grid-cols-[320px_minmax(0,1fr)] lg:pr-2 lg:pb-2">
        <aside className="min-w-0">
          <fieldset disabled={state.pending} className="min-w-0 space-y-4">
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
        </aside>
        <section
          className={cn(
            "min-w-0 space-y-5 rounded-sheet bg-surface p-5 transition-opacity lg:min-h-[calc(100dvh-4rem)] lg:p-8 duration-200 ease-[var(--ease-kanon)]",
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
        </section>
      </main>
    </div>
  );
}

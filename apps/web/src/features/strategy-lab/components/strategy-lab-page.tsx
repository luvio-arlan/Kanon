"use client";

import type { BacktestRunSummary } from "@kanon/core";
import { Button, Card } from "@kanon/ui";
import { IconArrowLeft } from "@tabler/icons-react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { STRATEGY_TABS } from "../lib/lab-defaults";
import { useStrategyLab } from "../lib/use-strategy-lab";
import { HonestyPanel } from "./honesty-panel";
import { LabConfigPanel } from "./lab-config-panel";

const LabResults = dynamic(() => import("./lab-results").then((m) => m.LabResults), {
  ssr: false,
  loading: () => <div aria-busy="true" className="kanon-shimmer h-64 rounded-panel" />,
});

const KIND_LABEL = new Map<string, string>(STRATEGY_TABS.map((t) => [t.id, t.label]));

function RunHistory(p: {
  runs: readonly BacktestRunSummary[];
  activeId: string | null;
  onOpen: (id: string) => void;
}) {
  if (p.runs.length === 0) return null;
  return (
    <Card className="p-2">
      {p.runs.slice(0, 12).map((r) => (
        <button
          key={r.id}
          type="button"
          onClick={() => p.onOpen(r.id)}
          className={`flex w-full items-center justify-between gap-3 rounded-control px-3 py-2 text-left text-sm transition-colors hover:bg-muted/70 ${
            r.id === p.activeId ? "bg-muted text-ink-primary" : "text-ink-secondary"
          }`}
        >
          <span className="truncate">
            <span className="font-mono">{r.ticker}</span> ·{" "}
            {KIND_LABEL.get(r.strategyKind) ?? r.strategyKind}
          </span>
          <span className="font-mono text-xs tabular-nums text-ink-muted">
            {r.sharpe === null ? "—" : r.sharpe.toFixed(2)}
          </span>
        </button>
      ))}
    </Card>
  );
}

function LabHeader(p: { experimentId: string | null; onNewExperiment: () => void }) {
  return (
    <header className="flex items-center justify-between gap-4 border-b border-hairline px-6 py-4">
      <div className="flex items-center gap-3">
        <Link
          href="/"
          aria-label="返回工作台"
          className="text-ink-muted transition-colors hover:text-ink-primary"
        >
          <IconArrowLeft size={18} stroke={1.5} />
        </Link>
        <h1 className="text-lg font-semibold tracking-[-0.015em]">策略实验室</h1>
      </div>
      {p.experimentId ? (
        <Button variant="ghost" size="sm" onClick={p.onNewExperiment}>
          新实验
        </Button>
      ) : null}
    </header>
  );
}

export function StrategyLabPage(p: { initialRuns: BacktestRunSummary[]; initialTicker: string }) {
  const lab = useStrategyLab({ runs: p.initialRuns, ticker: p.initialTicker });
  const { state } = lab;
  return (
    <div className="min-h-dvh bg-canvas text-ink-primary">
      <LabHeader
        experimentId={state.pending ? null : state.experimentId}
        onNewExperiment={lab.newExperiment}
      />
      <main className="mx-auto grid w-full max-w-[1440px] gap-5 px-6 py-6 lg:grid-cols-[340px_minmax(0,1fr)]">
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
        <section className="min-w-0 space-y-5" aria-live="polite">
          {state.run ? (
            <>
              <LabResults run={state.run} />
              <HonestyPanel run={state.run} />
            </>
          ) : (
            <div className="flex min-h-[420px] items-center justify-center rounded-panel border border-hairline text-sm text-ink-muted">
              配置策略后运行回测
            </div>
          )}
        </section>
      </main>
    </div>
  );
}

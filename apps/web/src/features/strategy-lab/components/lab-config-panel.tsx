"use client";

import type { BacktestConfig, BacktestStrategyKind } from "@kanon/core";
import { Button, Card, cn, DisciplineSwitch, Input, SegmentedTabs } from "@kanon/ui";
import { useEffect, useId, useState } from "react";
import { PARAM_FIELDS, STRATEGY_TABS } from "../lib/lab-defaults";

const fmtNum = (v: number) => (Number.isFinite(v) ? String(v) : "");

function NumberField(p: {
  label: string;
  value: number;
  step: number;
  suffix?: string;
  onChange: (v: number) => void;
}) {
  const id = useId();
  const [text, setText] = useState(() => fmtNum(p.value));
  useEffect(() => setText(fmtNum(p.value)), [p.value]);
  return (
    <div className="grid gap-1.5 text-xs text-ink-muted">
      <label htmlFor={id}>
        {p.label}
        {p.suffix ? <span className="ml-1 font-mono">{p.suffix}</span> : null}
      </label>
      <Input
        id={id}
        type="number"
        inputMode="decimal"
        step={p.step}
        value={text}
        onChange={(e) => {
          setText(e.target.value);
          const num = Number(e.target.value);
          if (e.target.value.trim() !== "" && Number.isFinite(num)) p.onChange(num);
        }}
        onBlur={() => {
          if (text.trim() === "" || !Number.isFinite(Number(text))) setText(fmtNum(p.value));
        }}
        className="font-mono tabular-nums"
      />
    </div>
  );
}

function TextField(p: {
  label: string;
  value: string;
  type?: string;
  onChange: (v: string) => void;
}) {
  const id = useId();
  return (
    <div className="grid gap-1.5 text-xs text-ink-muted">
      <label htmlFor={id}>{p.label}</label>
      <Input
        id={id}
        type={p.type ?? "text"}
        value={p.value}
        onChange={(e) => p.onChange(e.target.value)}
        className={p.type === "date" ? "px-2.5 font-mono text-xs tabular-nums" : "font-mono"}
      />
    </div>
  );
}

function StrategyKindGrid(p: {
  value: BacktestStrategyKind;
  onChange: (kind: BacktestStrategyKind) => void;
}) {
  return (
    <div
      role="tablist"
      aria-label="策略类型"
      className="grid grid-cols-3 gap-1 rounded-control border border-hairline bg-muted/80 p-1 shadow-input"
    >
      {STRATEGY_TABS.map((tab) => {
        const active = tab.id === p.value;
        return (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => p.onChange(tab.id)}
            className={cn(
              "cursor-pointer truncate rounded-item border px-2 py-1.5 text-xs font-medium transition-all duration-150 ease-[var(--ease-kanon)]",
              active
                ? "border-hairline/80 bg-surface text-ink-primary shadow-button"
                : "border-transparent text-ink-muted hover:bg-surface/45 hover:text-ink-primary",
            )}
          >
            {tab.label}
          </button>
        );
      })}
    </div>
  );
}

function StrategyParams(p: {
  config: BacktestConfig;
  onStrategy: (patch: Record<string, unknown>) => void;
}) {
  const s = p.config.strategy;
  return (
    <div className="grid grid-cols-2 gap-3">
      {s.kind === "valuation_band" ? (
        <SegmentedTabs
          className="col-span-2"
          layoutId="lab-band-metric"
          value={s.metric}
          onChange={(metric) => p.onStrategy({ metric })}
          items={[
            { id: "pe", label: "P/E" },
            { id: "fcf_yield", label: "FCF 收益率 %" },
          ]}
        />
      ) : null}
      {PARAM_FIELDS[s.kind].map((f) => (
        <NumberField
          key={f.key}
          label={f.label}
          step={f.step}
          suffix={f.suffix}
          value={Number(Reflect.get(s, f.key))}
          onChange={(v) => p.onStrategy({ [f.key]: v })}
        />
      ))}
      {s.kind === "value_averaging" ? (
        <div className="col-span-2">
          <DisciplineSwitch
            label="允许卖出"
            isSelected={s.allowSell}
            onChange={(allowSell) => p.onStrategy({ allowSell })}
          />
        </div>
      ) : null}
    </div>
  );
}

type NumericConfigKey = "initialCapital" | "riskFreeRatePct" | "commissionBps" | "slippageBps";

const COMMON_NUMBERS: ReadonlyArray<{
  key: NumericConfigKey;
  label: string;
  suffix: string;
  step: number;
}> = [
  { key: "initialCapital", label: "初始资金", suffix: "$", step: 1000 },
  { key: "riskFreeRatePct", label: "无风险利率", suffix: "%", step: 0.25 },
  { key: "commissionBps", label: "佣金", suffix: "bps", step: 1 },
  { key: "slippageBps", label: "滑点", suffix: "bps", step: 1 },
];

function CommonFields(p: {
  config: BacktestConfig;
  onConfig: (patch: Partial<BacktestConfig>) => void;
}) {
  const c = p.config;
  return (
    <div className="grid grid-cols-2 gap-3">
      <div className="col-span-2">
        <TextField
          label="标的"
          value={c.ticker}
          onChange={(v) => p.onConfig({ ticker: v.trim().toUpperCase() })}
        />
      </div>
      <TextField
        label="开始"
        type="date"
        value={c.startDate}
        onChange={(startDate) => p.onConfig({ startDate })}
      />
      <TextField
        label="结束"
        type="date"
        value={c.endDate}
        onChange={(endDate) => p.onConfig({ endDate })}
      />
      {COMMON_NUMBERS.map((f) => (
        <NumberField
          key={f.key}
          label={f.label}
          suffix={f.suffix}
          step={f.step}
          value={c[f.key]}
          onChange={(v) => p.onConfig({ [f.key]: v })}
        />
      ))}
      <div className="col-span-2">
        <DisciplineSwitch
          label="分红再投"
          isSelected={c.reinvestDividends}
          onChange={(reinvestDividends) => p.onConfig({ reinvestDividends })}
        />
      </div>
    </div>
  );
}

export function LabConfigPanel(p: {
  config: BacktestConfig;
  pending: boolean;
  error: string | null;
  onConfig: (patch: Partial<BacktestConfig>) => void;
  onStrategy: (patch: Record<string, unknown>) => void;
  onKind: (kind: BacktestStrategyKind) => void;
  onRun: () => void;
}) {
  return (
    <Card className="p-5">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          p.onRun();
        }}
        className="space-y-5"
      >
        <CommonFields config={p.config} onConfig={p.onConfig} />
        <div className="space-y-3 border-t border-hairline pt-5">
          <StrategyKindGrid value={p.config.strategy.kind} onChange={p.onKind} />
          <StrategyParams config={p.config} onStrategy={p.onStrategy} />
        </div>
        {p.error ? (
          <p
            role="alert"
            className="rounded-control border border-status-fail/25 bg-status-fail-soft px-3 py-2 text-xs text-status-fail"
          >
            {p.error}
          </p>
        ) : null}
        <Button
          type="submit"
          variant="primary"
          className="w-full"
          loading={p.pending}
          disabled={p.pending}
        >
          运行回测
        </Button>
      </form>
    </Card>
  );
}

"use client";

import {
  type BacktestConfig,
  BacktestConfigSchema,
  type BacktestRun,
  type BacktestRunSummary,
  type BacktestStrategyKind,
} from "@kanon/core";
import { type Dispatch, type SetStateAction, useCallback, useState } from "react";
import { getBacktestRun, listBacktestRuns, runBacktest } from "./lab-api";
import { defaultConfig, defaultStrategy } from "./lab-defaults";

export interface StrategyLabState {
  config: BacktestConfig;
  run: BacktestRun | null;
  runs: BacktestRunSummary[];
  experimentId: string | null;
  pending: boolean;
  error: string | null;
}

type SetLab = Dispatch<SetStateAction<StrategyLabState>>;

async function submitRun(state: StrategyLabState, setState: SetLab): Promise<void> {
  const parsed = BacktestConfigSchema.safeParse(state.config);
  if (!parsed.success) {
    setState((s) => ({ ...s, error: parsed.error.issues[0]?.message ?? "配置无效" }));
    return;
  }
  setState((s) => ({ ...s, pending: true, error: null }));
  const res = await runBacktest({
    config: parsed.data,
    ...(state.experimentId ? { experimentId: state.experimentId } : {}),
  });
  if (!res.ok) {
    setState((s) => ({ ...s, pending: false, error: res.error }));
    return;
  }
  const list = await listBacktestRuns();
  setState((s) => ({
    ...s,
    pending: false,
    run: res.data,
    experimentId: res.data.experimentId,
    runs: list.ok ? list.data.runs : s.runs,
  }));
}

async function openSavedRun(id: string, setState: SetLab): Promise<void> {
  setState((s) => ({ ...s, pending: true, error: null }));
  const res = await getBacktestRun(id);
  setState((s) =>
    res.ok
      ? {
          ...s,
          pending: false,
          run: res.data,
          config: res.data.config,
          experimentId: res.data.experimentId,
          error: null,
        }
      : { ...s, pending: false, error: res.error },
  );
}

export function useStrategyLab(initial: { runs: BacktestRunSummary[]; ticker: string }) {
  const [state, setState] = useState<StrategyLabState>(() => ({
    config: defaultConfig(initial.ticker),
    run: null,
    runs: initial.runs,
    experimentId: null,
    pending: false,
    error: null,
  }));

  const patchConfig = useCallback((patch: Partial<BacktestConfig>) => {
    setState((s) => ({ ...s, config: { ...s.config, ...patch } }));
  }, []);

  const patchStrategy = useCallback((patch: Record<string, unknown>) => {
    setState((s) => ({
      ...s,
      config: {
        ...s.config,
        strategy: { ...s.config.strategy, ...patch } as BacktestConfig["strategy"],
      },
    }));
  }, []);

  const selectKind = useCallback((kind: BacktestStrategyKind) => {
    setState((s) => ({ ...s, config: { ...s.config, strategy: defaultStrategy(kind) } }));
  }, []);

  const newExperiment = useCallback(
    () => setState((s) => ({ ...s, experimentId: null, run: null, error: null })),
    [],
  );
  const submit = useCallback(() => submitRun(state, setState), [state]);
  const openRun = useCallback((id: string) => openSavedRun(id, setState), []);

  return { state, patchConfig, patchStrategy, selectKind, newExperiment, submit, openRun };
}

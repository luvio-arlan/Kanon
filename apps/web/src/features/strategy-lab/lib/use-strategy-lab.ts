"use client";

import {
  type BacktestConfig,
  BacktestConfigSchema,
  type BacktestRun,
  type BacktestRunSummary,
  type BacktestStrategyKind,
} from "@kanon/core";
import {
  type Dispatch,
  type MutableRefObject,
  type SetStateAction,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import { useOnUnmount } from "@/shared/hooks/use-on-unmount";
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

interface LabReqGuard {
  abortRef: MutableRefObject<AbortController | null>;
  seqRef: MutableRefObject<number>;
}

function beginLabRequest(guard: LabReqGuard): { seq: number; signal: AbortSignal } {
  guard.abortRef.current?.abort();
  const ctrl = new AbortController();
  guard.abortRef.current = ctrl;
  guard.seqRef.current += 1;
  return { seq: guard.seqRef.current, signal: ctrl.signal };
}

async function submitRun(
  state: StrategyLabState,
  setState: SetLab,
  guard: LabReqGuard,
): Promise<void> {
  const parsed = BacktestConfigSchema.safeParse(state.config);
  if (!parsed.success) {
    setState((s) => ({ ...s, error: parsed.error.issues[0]?.message ?? "配置无效" }));
    return;
  }
  const { seq, signal } = beginLabRequest(guard);
  setState((s) => ({ ...s, pending: true, error: null }));
  const res = await runBacktest(
    { config: parsed.data, ...(state.experimentId ? { experimentId: state.experimentId } : {}) },
    signal,
  );
  if (signal.aborted || guard.seqRef.current !== seq) return;
  if (!res.ok) {
    setState((s) => ({ ...s, pending: false, error: res.error }));
    return;
  }
  setState((s) => ({
    ...s,
    pending: false,
    run: res.data,
    experimentId: res.data.experimentId,
  }));
  void listBacktestRuns(signal).then((list) => {
    if (signal.aborted || guard.seqRef.current !== seq || !list.ok) return;
    setState((s) => ({ ...s, runs: list.data.runs }));
  });
}

async function openSavedRun(id: string, setState: SetLab, guard: LabReqGuard): Promise<void> {
  const { seq, signal } = beginLabRequest(guard);
  setState((s) => ({ ...s, pending: true, error: null }));
  const res = await getBacktestRun(id, signal);
  if (signal.aborted || guard.seqRef.current !== seq) return;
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
  const abortRef = useRef<AbortController | null>(null);
  const seqRef = useRef(0);
  const autoLoadedRef = useRef(false);
  const stateRef = useRef(state);
  stateRef.current = state;
  useOnUnmount(() => abortRef.current?.abort());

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
  const newExperiment = useCallback(() => {
    abortRef.current?.abort();
    setState((s) => ({ ...s, experimentId: null, run: null, pending: false, error: null }));
  }, []);
  const submit = useCallback(() => submitRun(stateRef.current, setState, { abortRef, seqRef }), []);
  const openRun = useCallback((id: string) => openSavedRun(id, setState, { abortRef, seqRef }), []);

  useEffect(() => {
    if (autoLoadedRef.current || !initial.runs[0]) return;
    autoLoadedRef.current = true;
    void openSavedRun(initial.runs[0].id, setState, { abortRef, seqRef });
  }, [initial.runs]);

  return { state, patchConfig, patchStrategy, selectKind, newExperiment, submit, openRun };
}

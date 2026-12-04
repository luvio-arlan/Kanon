"use client";

import type {
  EarningsDeltaOpenOrUpdateInput,
  EarningsDeltaRecord,
  EarningsDeltaSignInput,
} from "@kanon/core";
import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import {
  apiListEarningsDeltas,
  apiOpenOrUpdateEarningsDelta,
  apiSignEarningsDelta,
} from "../../lib/earnings-delta-api";

export type PanelMode = "view" | "create" | "append";

function upsertDelta(
  prev: readonly EarningsDeltaRecord[],
  next: EarningsDeltaRecord,
): EarningsDeltaRecord[] {
  const idx = prev.findIndex((d) => d.id === next.id);
  if (idx === -1) return [next, ...prev];
  return prev.map((d) => (d.id === next.id ? next : d));
}

function useDeltaMutationHandlers(params: {
  thesisId: string;
  setBusy: (b: boolean) => void;
  setDeltas: React.Dispatch<React.SetStateAction<EarningsDeltaRecord[]>>;
  setActiveId: (id: string) => void;
  setMode: (m: PanelMode) => void;
}) {
  const { thesisId, setBusy, setDeltas, setActiveId, setMode } = params;

  const handleOpenOrUpdate = async (input: EarningsDeltaOpenOrUpdateInput): Promise<boolean> => {
    setBusy(true);
    try {
      const res = await apiOpenOrUpdateEarningsDelta(thesisId, input);
      if (!res.ok) {
        toast.error(res.error);
        return false;
      }
      setDeltas((prev) => upsertDelta(prev, res.delta));
      setActiveId(res.delta.id);
      setMode("view");
      toast.success(res.idempotentReplay ? "已同步财报变更单" : "已保存财报变更单");
      return true;
    } finally {
      setBusy(false);
    }
  };

  const handleSign = async (input: EarningsDeltaSignInput): Promise<boolean> => {
    setBusy(true);
    try {
      const res = await apiSignEarningsDelta(thesisId, input);
      if (!res.ok) {
        toast.error(res.error);
        return false;
      }
      setDeltas((prev) => upsertDelta(prev, res.delta));
      setActiveId(res.delta.id);
      toast.success(res.idempotentReplay ? "该变更单已完成签字" : "已签字定稿");
      return true;
    } finally {
      setBusy(false);
    }
  };

  return { handleOpenOrUpdate, handleSign };
}

function useDeltaLoader(
  thesisId: string,
  setDeltas: React.Dispatch<React.SetStateAction<EarningsDeltaRecord[]>>,
  setActiveId: React.Dispatch<React.SetStateAction<string | null>>,
  setMode: (m: PanelMode) => void,
) {
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const reqSeqRef = useRef(0);

  const reload = useCallback(async () => {
    const seq = ++reqSeqRef.current;
    setLoading(true);
    setLoadError(null);
    const res = await apiListEarningsDeltas(thesisId);
    if (reqSeqRef.current !== seq) return;
    setLoading(false);
    if (!res.ok) {
      setLoadError(res.error);
      return;
    }
    setDeltas(res.deltas);
    setActiveId((cur) =>
      cur && res.deltas.some((d) => d.id === cur) ? cur : (res.deltas[0]?.id ?? null),
    );
    setMode(res.deltas.length === 0 ? "create" : "view");
  }, [thesisId, setDeltas, setActiveId, setMode]);

  useEffect(() => {
    void reload();
    return () => {
      reqSeqRef.current += 1;
    };
  }, [reload]);

  return { loading, loadError, reload };
}

export function useEarningsDeltaPanelState(thesisId: string) {
  const [deltas, setDeltas] = useState<EarningsDeltaRecord[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [mode, setMode] = useState<PanelMode>("view");
  const [busy, setBusy] = useState(false);
  const loader = useDeltaLoader(thesisId, setDeltas, setActiveId, setMode);
  const mutations = useDeltaMutationHandlers({
    thesisId,
    setBusy,
    setDeltas,
    setActiveId,
    setMode,
  });
  return { deltas, activeId, mode, busy, setActiveId, setMode, ...loader, ...mutations };
}

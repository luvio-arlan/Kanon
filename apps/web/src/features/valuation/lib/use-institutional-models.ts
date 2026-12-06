import {
  computeLiveModel,
  deriveDefaultLiveDrivers,
  type LiveModelDriverInputs,
  LiveModelDriverInputsSchema,
  type SecAnnualFinancial,
} from "@kanon/core";
import { formatMoney } from "@kanon/ui";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { kanonDownloadFile } from "@/shared/lib/kanon-fetch";
import {
  computeValuationBandMetrics,
  extractLiveInputsFromVersion,
  type LiveModelLocalDraft,
  readLiveModelDraft,
  resolveDefaultWacc,
  stampDriverProvenance,
  writeLiveModelDraft,
} from "./live-model-draft";
import {
  apiListModelVersions,
  apiSaveModelVersion,
  type SavedModelVersion,
} from "./model-versions-api";

export interface InstitutionalModelsPanelProps {
  thesisId: string;
  ticker: string;
  sectorTag: string;
  currency: string;
  currentPrice: number;
  horizonYears: number;
  secAnnuals: readonly SecAnnualFinancial[];
  priceAsOf: string;
  onFlushValuationDraft?: () => Promise<void>;
}

const CORE_SCENARIO_KEYS = new Set([
  "waccPct",
  "initialRevenueGrowthPct",
  "terminalGrowthPct",
  "initialEbitMarginPct",
  "terminalEbitMarginPct",
]);

const detached = { activeVersionId: null, activeVersionNum: null, reopenedServerFairValue: null };

function buildReopenedDraft(version: SavedModelVersion): LiveModelLocalDraft | null {
  const drivers = extractLiveInputsFromVersion(version);
  if (!drivers) return null;
  const fv = version.outputs.fairValuePerShare;
  return {
    drivers,
    hasUnsavedDraft: false,
    activeVersionId: version.id,
    activeVersionNum: version.versionNum,
    reopenedServerFairValue: typeof fv === "number" ? fv : null,
  };
}

function useModelArchive(thesisId: string) {
  const [draft, setDraft] = useState<LiveModelLocalDraft | null>(null);
  const [versions, setVersions] = useState<SavedModelVersion[]>([]);
  const refs = useRef<{
    rev: number;
    listRev: number;
    mount: number;
    timer: ReturnType<typeof setTimeout> | null;
    pending: LiveModelLocalDraft | null;
  }>({ rev: 0, listRev: 0, mount: 0, timer: null, pending: null });
  const flush = useCallback(() => {
    if (refs.current.timer) clearTimeout(refs.current.timer);
    refs.current.timer = null;
    const next = refs.current.pending;
    refs.current.pending = null;
    if (next && !writeLiveModelDraft(thesisId, next)) toast.error("本地草稿未保存");
  }, [thesisId]);
  useEffect(() => {
    const token = ++refs.current.mount;
    setDraft(readLiveModelDraft(thesisId));
    const initial = refs.current.listRev;
    void apiListModelVersions(thesisId).then((rows) => {
      if (refs.current.mount === token && initial === refs.current.listRev) setVersions(rows);
    });
    window.addEventListener("pagehide", flush);
    window.addEventListener("beforeunload", flush);
    return () => {
      window.removeEventListener("pagehide", flush);
      window.removeEventListener("beforeunload", flush);
      flush();
      refs.current.mount++;
      refs.current.rev++;
    };
  }, [thesisId, flush]);
  function persist(next: LiveModelLocalDraft) {
    refs.current.rev++;
    setDraft(next);
    refs.current.pending = next;
    if (refs.current.timer) clearTimeout(refs.current.timer);
    refs.current.timer = setTimeout(flush, 80);
  }
  const reopenVersion = (version: SavedModelVersion) => {
    const next = buildReopenedDraft(version);
    if (next) persist(next);
  };
  return { draft, versions, setVersions, refs, persist, reopenVersion };
}

async function applySavedSnapshot(
  p: InstitutionalModelsPanelProps,
  archive: ReturnType<typeof useModelArchive>,
  version: SavedModelVersion,
  token: number,
  initial: number,
) {
  if (archive.refs.current.rev === initial) archive.reopenVersion(version);
  const fv = version.outputs.fairValuePerShare;
  toast.success(
    typeof fv === "number" ? `已保存快照 · 公允价 ${formatMoney(fv, p.currency)}` : "已保存快照",
  );
  const listToken = ++archive.refs.current.listRev;
  const rows = await apiListModelVersions(p.thesisId);
  if (archive.refs.current.mount === token && archive.refs.current.listRev === listToken) {
    archive.setVersions(rows);
  }
}

function useSnapshot(
  p: InstitutionalModelsPanelProps,
  archive: ReturnType<typeof useModelArchive>,
  drivers: LiveModelDriverInputs,
) {
  const [saving, setSaving] = useState(false);
  async function snapshot() {
    if (saving) return;
    setSaving(true);
    const { mount: token, rev: initial } = archive.refs.current;
    try {
      await p.onFlushValuationDraft?.();
      if (archive.refs.current.mount !== token) return;
      const res = await apiSaveModelVersion(p.thesisId, {
        label: `${p.ticker} DCF · ${drivers.waccPct}% WACC`,
        modelKind: "live_model",
        liveInputs: stampDriverProvenance(drivers),
      });
      if (archive.refs.current.mount !== token) return;
      if (!res.ok) return void toast.error(res.error);
      await applySavedSnapshot(p, archive, res.version, token, initial);
    } finally {
      if (archive.refs.current.mount === token) setSaving(false);
    }
  }
  return { saving, snapshot };
}

function useModelCalculation(p: InstitutionalModelsPanelProps, draft: LiveModelLocalDraft | null) {
  const { ticker, sectorTag, currency, currentPrice, horizonYears, secAnnuals, priceAsOf } = p;
  const defaults = useMemo(
    () => ({
      ...deriveDefaultLiveDrivers({ annuals: secAnnuals, currentPrice, priceAsOf }),
      waccPct: resolveDefaultWacc(secAnnuals, currentPrice),
      scenarios: undefined,
    }),
    [secAnnuals, currentPrice, priceAsOf],
  );
  const drivers = draft?.drivers ?? defaults;
  const driversRef = useRef(drivers);
  driversRef.current = drivers;
  const mathDriversKey = JSON.stringify({ ...drivers, assumptionMeta: undefined });
  const mathDrivers = useMemo(() => {
    void mathDriversKey;
    return { ...driversRef.current, assumptionMeta: {} };
  }, [mathDriversKey]);
  const liveModel = useMemo(
    () =>
      computeLiveModel({
        ticker,
        sectorTag,
        currency,
        currentPrice,
        horizonYears,
        annuals: secAnnuals,
        drivers: mathDrivers,
      }),
    [ticker, sectorTag, currency, currentPrice, horizonYears, secAnnuals, mathDrivers],
  );
  const band = useMemo(
    () => (liveModel.status === "ready" ? computeValuationBandMetrics(liveModel) : null),
    [liveModel],
  );
  return { drivers, liveModel, band };
}

export function useInstitutionalModels(p: InstitutionalModelsPanelProps) {
  const { thesisId, ticker } = p;
  const archive = useModelArchive(thesisId);
  const { drivers, liveModel, band } = useModelCalculation(p, archive.draft);
  const draft = archive.draft ?? { ...detached, drivers, hasUnsavedDraft: false };
  const save = useSnapshot(p, archive, drivers);
  function edit(patch: Partial<LiveModelDriverInputs>, silent = false): boolean {
    const resetScenarios = Object.keys(patch).some((k) => CORE_SCENARIO_KEYS.has(k));
    const next: LiveModelDriverInputs = {
      ...drivers,
      ...patch,
      ...(resetScenarios ? { scenarios: undefined } : {}),
    };
    if (!LiveModelDriverInputsSchema.safeParse(next).success) {
      if (!silent) toast.error("请检查假设范围及 WACC 与永续增长率的利差");
      return false;
    }
    archive.persist({ ...detached, drivers: next, hasUnsavedDraft: true });
    return true;
  }
  async function exportXlsx(versionId?: string) {
    const suffix = versionId ? `&versionId=${encodeURIComponent(versionId)}` : "";
    const slug = ticker.toLowerCase().replace(/[^a-z0-9]/g, "") || "thesis";
    const res = await kanonDownloadFile(
      `/api/export/thesis/${thesisId}?format=xlsx${suffix}`,
      `kanon-${slug}-live-model.xlsx`,
    );
    if (!res.ok) toast.error(res.error);
  }
  const reopenParityOk =
    liveModel.status === "ready" &&
    draft.reopenedServerFairValue !== null &&
    Math.abs(liveModel.baseDcf.fairValuePerShare - draft.reopenedServerFairValue) <= 0.01;
  return {
    ...draft,
    ...save,
    liveModel,
    band,
    versions: archive.versions,
    reopenVersion: archive.reopenVersion,
    edit,
    exportXlsx,
    reopenParityOk,
  };
}

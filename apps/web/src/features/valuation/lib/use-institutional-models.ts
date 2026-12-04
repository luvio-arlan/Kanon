import {
  calculateWacc,
  computeLiveModel,
  deriveDefaultLiveDrivers,
  extractHonestSecBase,
  type LiveModelDriverInputs,
  LiveModelDriverInputsSchema,
  type SecAnnualFinancial,
} from "@kanon/core";
import { formatMoney } from "@kanon/ui";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { kanonDownloadFile } from "@/shared/lib/kanon-fetch";
import {
  computeValuationBandMetrics,
  extractLiveInputsFromVersion,
  type LiveModelLocalDraft,
  readLiveModelDraft,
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

function resolveDefaultWacc(annuals: readonly SecAnnualFinancial[], currentPrice: number): number {
  const base = extractHonestSecBase(annuals);
  if (!base?.balanceSheetComplete || !Number.isFinite(currentPrice) || currentPrice <= 0) return 9;
  return calculateWacc({
    riskFreeRatePct: 4.25,
    equityRiskPremiumPct: 5,
    beta: 1.05,
    preTaxCostOfDebtPct: 5.5,
    marginalTaxRatePct: 21,
    // @kanon-marketcap-ok: WACC capital structure market-cap weighting
    marketCapB: Math.max(1, (base.sharesM * currentPrice) / 1000),
    totalDebtB: base.debtB,
  }).waccPct;
}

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
  const revision = useRef(0);
  const listRevision = useRef(0);
  const mountToken = useRef(0);
  useEffect(() => {
    const token = ++mountToken.current;
    setDraft(readLiveModelDraft(thesisId));
    const initial = listRevision.current;
    void apiListModelVersions(thesisId).then((rows) => {
      if (mountToken.current === token && initial === listRevision.current) setVersions(rows);
    });
    return () => {
      mountToken.current++;
      revision.current++;
    };
  }, [thesisId]);
  function persist(next: LiveModelLocalDraft) {
    revision.current++;
    setDraft(next);
    try {
      writeLiveModelDraft(thesisId, next);
    } catch (err) {
      void err;
      toast.error("本地草稿未保存");
    }
  }
  const reopenVersion = (version: SavedModelVersion) => {
    const next = buildReopenedDraft(version);
    if (next) persist(next);
  };
  return {
    draft,
    versions,
    setVersions,
    revision,
    listRevision,
    mountToken,
    persist,
    reopenVersion,
  };
}

async function applySavedSnapshot(
  p: InstitutionalModelsPanelProps,
  archive: ReturnType<typeof useModelArchive>,
  version: SavedModelVersion,
  token: number,
  initial: number,
) {
  if (archive.revision.current === initial) archive.reopenVersion(version);
  const fv = version.outputs.fairValuePerShare;
  toast.success(
    typeof fv === "number" ? `已保存快照 · 公允价 ${formatMoney(fv, p.currency)}` : "已保存快照",
  );
  const listToken = ++archive.listRevision.current;
  const rows = await apiListModelVersions(p.thesisId);
  if (archive.mountToken.current === token && archive.listRevision.current === listToken) {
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
    const token = archive.mountToken.current;
    const initial = archive.revision.current;
    try {
      await p.onFlushValuationDraft?.();
      if (archive.mountToken.current !== token) return;
      const res = await apiSaveModelVersion(p.thesisId, {
        label: `${p.ticker} DCF · ${drivers.waccPct}% WACC`,
        modelKind: "live_model",
        liveInputs: stampDriverProvenance(drivers),
      });
      if (archive.mountToken.current !== token) return;
      if (!res.ok) return void toast.error(res.error);
      await applySavedSnapshot(p, archive, res.version, token, initial);
    } finally {
      if (archive.mountToken.current === token) setSaving(false);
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
  const liveModel = useMemo(
    () =>
      computeLiveModel({
        ticker,
        sectorTag,
        currency,
        currentPrice,
        horizonYears,
        annuals: secAnnuals,
        drivers,
      }),
    [ticker, sectorTag, currency, currentPrice, horizonYears, secAnnuals, drivers],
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

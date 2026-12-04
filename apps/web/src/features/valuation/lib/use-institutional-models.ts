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
import {
  computeValuationBandMetrics,
  extractLiveInputsFromVersion,
  type LiveModelLocalDraft,
  readLiveModelDraft,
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

function useModelArchive(thesisId: string) {
  const [draft, setDraft] = useState<LiveModelLocalDraft | null>(null);
  const [versions, setVersions] = useState<SavedModelVersion[]>([]);
  const revision = useRef(0);
  const listRevision = useRef(0);
  useEffect(() => {
    let current = true;
    setDraft(readLiveModelDraft(thesisId));
    const initial = listRevision.current;
    void apiListModelVersions(thesisId).then((rows) => {
      if (current && initial === listRevision.current) setVersions(rows);
    });
    return () => {
      current = false;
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
  function reopenVersion(version: SavedModelVersion) {
    const drivers = extractLiveInputsFromVersion(version);
    if (!drivers) return;
    const fv = version.outputs.fairValuePerShare;
    persist({
      drivers,
      hasUnsavedDraft: false,
      activeVersionId: version.id,
      activeVersionNum: version.versionNum,
      reopenedServerFairValue: typeof fv === "number" ? fv : null,
    });
  }
  return { draft, versions, setVersions, revision, listRevision, persist, reopenVersion };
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
    await p.onFlushValuationDraft?.();
    const initial = archive.revision.current;
    const stampedDrivers: LiveModelDriverInputs = {
      ...drivers,
      assumptionMeta: {
        ...drivers.assumptionMeta,
        model: {
          owner: "",
          note: "",
          ...drivers.assumptionMeta.model,
          updatedAt: new Date().toISOString(),
        },
      },
    };
    const res = await apiSaveModelVersion(p.thesisId, {
      label: `${p.ticker} DCF · ${drivers.waccPct}% WACC`,
      modelKind: "live_model",
      liveInputs: stampedDrivers,
    });
    if (!res.ok) {
      setSaving(false);
      return void toast.error(res.error);
    }
    if (archive.revision.current === initial) archive.reopenVersion(res.version);
    const fv = res.version.outputs.fairValuePerShare;
    toast.success(
      typeof fv === "number" ? `已保存快照 · 公允价 ${formatMoney(fv, p.currency)}` : "已保存快照",
    );
    archive.listRevision.current++;
    archive.setVersions(await apiListModelVersions(p.thesisId));
    setSaving(false);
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
  const { thesisId } = p;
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
  const exportXlsx = (versionId?: string) =>
    window.location.assign(
      `/api/export/thesis/${thesisId}?format=xlsx${versionId ? `&versionId=${encodeURIComponent(versionId)}` : ""}`,
    );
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

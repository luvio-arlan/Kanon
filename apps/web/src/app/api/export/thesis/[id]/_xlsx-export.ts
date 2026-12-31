import {
  buildLiveModelXlsx,
  computeLiveModel,
  deriveDefaultLiveDrivers,
  type LiveModelDriverInputs,
  LiveModelDriverInputsSchema,
  referencePriceDate,
  resolveThesisCurrency,
  type SecAnnualFinancial,
} from "@kanon/core";
import {
  getModelVersionById,
  getSecSnapshotForUser,
  type getThesisById,
  type KanonDb,
  listModelVersions,
  type ModelVersionRecord,
} from "@kanon/core/db";
import { z } from "zod";
import { apiHeaders, jsonError } from "../../../_lib/http";

const XLSX_MIME = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

const MODEL_ERROR_META = {
  template_inapplicable: { status: 422, code: "TEMPLATE_INAPPLICABLE" },
  missing_balance_sheet: { status: 422, code: "MISSING_BALANCE_SHEET" },
  missing_base: { status: 422, code: "MISSING_SEC_BASE" },
  invalid_inputs: { status: 400, code: "INVALID_MODEL_INPUTS" },
} as const;

const FrozenSnapshotSchema = z.object({
  currentPrice: z.number().finite().positive().optional(),
  horizonYears: z.number().int().min(1).max(15).optional(),
  priceAsOf: z.string().trim().min(1).max(40).optional(),
  base: z
    .object({
      fiscalYear: z.string().min(1),
      periodEndDate: z.string().nullable().optional(),
      revB: z.number().finite().positive(),
      sharesM: z.number().finite().positive(),
      cashB: z.number().finite().nonnegative(),
      debtB: z.number().finite().nonnegative(),
    })
    .optional(),
});

type FrozenSnapshot = z.infer<typeof FrozenSnapshotSchema>;

function parseDriversFromVersion(version: ModelVersionRecord): LiveModelDriverInputs | null {
  const raw =
    "liveInputs" in version.inputs
      ? version.inputs.liveInputs
      : version.modelKind === "live_model"
        ? version.inputs
        : null;
  if (!raw) return null;
  const parsed = LiveModelDriverInputsSchema.safeParse(raw);
  return parsed.success ? parsed.data : null;
}

function frozenBaseToAnnual(base: NonNullable<FrozenSnapshot["base"]>): SecAnnualFinancial {
  return {
    fiscalYear: base.fiscalYear,
    periodEndDate: base.periodEndDate ?? undefined,
    revenue: base.revB * 1e9,
    dilutedShares: base.sharesM * 1e6,
    cashAndEquiv: base.cashB * 1e9,
    totalDebt: base.debtB * 1e9,
    grossProfit: null,
    grossMarginPct: null,
    netIncome: null,
    operatingCashFlow: null,
    capex: null,
    freeCashFlow: null,
    dilutedEps: null,
  };
}

async function resolveExportSelection(
  tx: KanonDb,
  thesisId: string,
  versionId: string | null,
): Promise<
  | { ok: true; drivers: LiveModelDriverInputs | null; frozen: FrozenSnapshot | null }
  | { ok: false; status: number; code: string; message: string }
> {
  if (versionId) {
    const match = await getModelVersionById(tx, thesisId, versionId);
    if (!match) {
      return {
        ok: false,
        status: 404,
        code: "MODEL_VERSION_NOT_FOUND",
        message: "未找到指定的模型快照版本。",
      };
    }
    const parsed = parseDriversFromVersion(match);
    if (!parsed) {
      return {
        ok: false,
        status: 422,
        code: "LEGACY_VERSION_NOT_EXPORTABLE",
        message: "该历史快照缺少活模型结构化参数，无法导出活公式 Excel。",
      };
    }
    const frozen = FrozenSnapshotSchema.safeParse(match.inputs);
    return { ok: true, drivers: parsed, frozen: frozen.success ? frozen.data : null };
  }
  const versions = await listModelVersions(tx, thesisId, 30);
  for (const version of versions) {
    const parsed = parseDriversFromVersion(version);
    if (parsed) return { ok: true, drivers: parsed, frozen: null };
  }
  return { ok: true, drivers: null, frozen: null };
}

function makeXlsxFileResponse(ticker: string, bytes: Uint8Array, startedAt: number) {
  const safeSlug = ticker.toLowerCase().replace(/[^a-z0-9]/g, "") || "thesis";
  return new Response(Buffer.from(bytes), {
    status: 200,
    headers: {
      ...apiHeaders(startedAt),
      "Content-Type": XLSX_MIME,
      "Content-Disposition": `attachment; filename="kanon-${safeSlug}-live-model.xlsx"`,
      "X-Content-Type-Options": "nosniff",
    },
  });
}

export async function buildXlsxExportResponse(params: {
  tx: KanonDb;
  thesis: NonNullable<Awaited<ReturnType<typeof getThesisById>>>;
  userId: string;
  versionId: string | null;
  startedAt: number;
}) {
  const { tx, thesis, userId, versionId, startedAt } = params;
  const [secSnapshot, selected] = await Promise.all([
    getSecSnapshotForUser(tx, thesis.ticker, userId),
    resolveExportSelection(tx, thesis.id, versionId),
  ]);
  if (!selected.ok) {
    return jsonError(selected.message, selected.status, startedAt, selected.code);
  }
  const frozen = selected.frozen;
  const annuals = frozen?.base ? [frozenBaseToAnnual(frozen.base)] : (secSnapshot?.annuals ?? []);
  const currentPrice = frozen?.currentPrice ?? thesis.currentPrice;
  const horizonYears = frozen?.horizonYears ?? thesis.horizonYears;
  const fallbackDate = frozen?.priceAsOf ?? (frozen ? "unavailable" : referencePriceDate(thesis));
  const drivers = selected.drivers ?? {
    ...deriveDefaultLiveDrivers({ annuals, currentPrice, priceAsOf: fallbackDate }),
    scenarios: undefined,
  };
  const priceAsOf = drivers.priceAsOf === "unavailable" ? fallbackDate : drivers.priceAsOf;
  const model = computeLiveModel({
    ticker: thesis.ticker,
    companyName: thesis.companyName,
    sectorTag: thesis.sectorTag,
    currency: resolveThesisCurrency({
      ticker: thesis.ticker,
      secReportingCurrency: secSnapshot?.reportingCurrency,
    }),
    currentPrice,
    horizonYears,
    annuals,
    drivers: { ...drivers, priceAsOf },
  });
  if (model.status !== "ready") {
    const meta = MODEL_ERROR_META[model.status];
    return jsonError(model.reason, meta.status, startedAt, meta.code);
  }
  const bytes = buildLiveModelXlsx({
    ticker: thesis.ticker,
    companyName: thesis.companyName,
    sectorTag: thesis.sectorTag,
    model,
  });
  return makeXlsxFileResponse(thesis.ticker, bytes, startedAt);
}

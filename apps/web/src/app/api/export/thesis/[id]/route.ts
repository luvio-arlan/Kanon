import {
  buildLiveModelXlsx,
  computeLiveModel,
  deriveDefaultLiveDrivers,
  formatGoogleDocHtml,
  formatThesisArchiveJson,
  formatThesisMarkdown,
  type LiveModelDriverInputs,
  LiveModelDriverInputsSchema,
} from "@kanon/core";
import {
  getModelVersionById,
  getSecSnapshotForUser,
  getThesisById,
  type KanonDb,
  listAgentRuns,
  listCopilotOutputs,
  listModelVersions,
  listQuarterlyReviews,
  listResearchNotes,
  listThesisRevisions,
  type ModelVersionRecord,
} from "@kanon/core/db";
import { requireWorkspaceContext } from "../../../_lib/auth-session";
import { apiHeaders, jsonError } from "../../../_lib/http";
import { requireThesisAccess } from "../../../_lib/thesis-guard";

export const dynamic = "force-dynamic";

interface RouteContext {
  params: Promise<{ id: string }>;
}

const XLSX_MIME = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

const MODEL_ERROR_META = {
  template_inapplicable: { status: 422, code: "TEMPLATE_INAPPLICABLE" },
  missing_balance_sheet: { status: 422, code: "MISSING_BALANCE_SHEET" },
  missing_base: { status: 422, code: "MISSING_SEC_BASE" },
  invalid_inputs: { status: 400, code: "INVALID_MODEL_INPUTS" },
} as const;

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

async function resolveExportDrivers(
  tx: KanonDb,
  thesisId: string,
  versionId: string | null,
): Promise<
  | { ok: true; drivers: LiveModelDriverInputs | null }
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
    return { ok: true, drivers: parsed };
  }
  const versions = await listModelVersions(tx, thesisId, 30);
  for (const version of versions) {
    const parsed = parseDriversFromVersion(version);
    if (parsed) return { ok: true, drivers: parsed };
  }
  return { ok: true, drivers: null };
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

async function buildXlsxExportResponse(params: {
  tx: KanonDb;
  thesis: NonNullable<Awaited<ReturnType<typeof getThesisById>>>;
  userId: string;
  versionId: string | null;
  startedAt: number;
}) {
  const { tx, thesis, userId, versionId, startedAt } = params;
  const [secSnapshot, selected] = await Promise.all([
    getSecSnapshotForUser(tx, thesis.ticker, userId),
    resolveExportDrivers(tx, thesis.id, versionId),
  ]);
  if (!selected.ok) {
    return jsonError(selected.message, selected.status, startedAt, selected.code);
  }
  const annuals = secSnapshot?.annuals ?? [];
  const priceAsOf = thesis.updatedAt.slice(0, 10);
  const drivers = selected.drivers ?? {
    ...deriveDefaultLiveDrivers({ annuals, currentPrice: thesis.currentPrice, priceAsOf }),
    scenarios: undefined,
  };
  const effectivePriceAsOf = drivers.priceAsOf === "unavailable" ? priceAsOf : drivers.priceAsOf;
  const model = computeLiveModel({
    ticker: thesis.ticker,
    companyName: thesis.companyName,
    sectorTag: thesis.sectorTag,
    currency: secSnapshot?.reportingCurrency ?? "USD",
    currentPrice: thesis.currentPrice,
    horizonYears: thesis.horizonYears,
    annuals,
    drivers: { ...drivers, priceAsOf: effectivePriceAsOf },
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

function buildExportResponse(
  format: string,
  thesis: NonNullable<Awaited<ReturnType<typeof getThesisById>>>,
  extras: Parameters<typeof formatThesisMarkdown>[1],
  startedAt: number,
) {
  const safeSlug = thesis.ticker.toLowerCase().replace(/[^a-z0-9]/g, "") || "thesis";
  if (format === "json") {
    return new Response(formatThesisArchiveJson(thesis, extras), {
      headers: {
        ...apiHeaders(startedAt),
        "Content-Type": "application/json; charset=utf-8",
        "Content-Disposition": `attachment; filename="kanon-${safeSlug}-archive.json"`,
      },
    });
  }
  if (format === "gdoc") {
    return new Response(formatGoogleDocHtml(thesis, extras), {
      headers: {
        ...apiHeaders(startedAt),
        "Content-Type": "text/html; charset=utf-8",
        "Content-Disposition": `attachment; filename="kanon-${safeSlug}-memo.html"`,
      },
    });
  }
  return new Response(formatThesisMarkdown(thesis, extras), {
    headers: {
      ...apiHeaders(startedAt),
      "Content-Type": "text/markdown; charset=utf-8",
      "Content-Disposition": `attachment; filename="kanon-${safeSlug}-memo.md"`,
    },
  });
}

export async function GET(request: Request, context: RouteContext) {
  const startedAt = performance.now();
  const auth = await requireWorkspaceContext(startedAt);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  const searchParams = new URL(request.url).searchParams;
  const format = searchParams.get("format") ?? "md";
  return auth.withDb(async (tx) => {
    const guard = await requireThesisAccess(tx, id, auth.user.id, "read", startedAt);
    if (!guard.ok) return guard.response;
    const thesis = await getThesisById(tx, id, auth.user.id);
    if (!thesis) return jsonError("未找到该研究标的。", 404, startedAt, "NOT_FOUND");
    if (format === "xlsx") {
      return buildXlsxExportResponse({
        tx,
        thesis,
        userId: auth.user.id,
        versionId: searchParams.get("versionId"),
        startedAt,
      });
    }
    const [secSnapshot, revisions, quarterlyReviews, copilotOutputs, agentRuns, researchNotes] =
      await Promise.all([
        getSecSnapshotForUser(tx, thesis.ticker, auth.user.id),
        listThesisRevisions(tx, id, 30),
        listQuarterlyReviews(tx, id),
        listCopilotOutputs(tx, id),
        listAgentRuns(tx, id, 5),
        listResearchNotes(tx, id, 200),
      ]);
    return buildExportResponse(
      format,
      thesis,
      { secSnapshot, revisions, quarterlyReviews, copilotOutputs, agentRuns, researchNotes },
      startedAt,
    );
  });
}

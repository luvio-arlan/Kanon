import { formatGoogleDocHtml, formatThesisArchiveJson, formatThesisMarkdown } from "@kanon/core";
import {
  getSecSnapshotForUser,
  getThesisById,
  listAgentRuns,
  listCopilotOutputs,
  listQuarterlyReviews,
  listResearchNotes,
  listThesisRevisions,
} from "@kanon/core/db";
import { requireWorkspaceContext } from "../../../_lib/auth-session";
import { apiHeaders, jsonError } from "../../../_lib/http";
import { checkPersistentRateLimit } from "../../../_lib/request-guards";
import { requireThesisAccess } from "../../../_lib/thesis-guard";
import { buildXlsxExportResponse } from "./_xlsx-export";

export const dynamic = "force-dynamic";

const EXPORT_RATE_POLICY = { bucket: "export_thesis", maxRequests: 30, windowMs: 60 * 1000 };

interface RouteContext {
  params: Promise<{ id: string }>;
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
        "X-Content-Type-Options": "nosniff",
      },
    });
  }
  if (format === "gdoc") {
    return new Response(formatGoogleDocHtml(thesis, extras), {
      headers: {
        ...apiHeaders(startedAt),
        "Content-Type": "text/html; charset=utf-8",
        "Content-Disposition": `attachment; filename="kanon-${safeSlug}-memo.html"`,
        "X-Content-Type-Options": "nosniff",
        "Content-Security-Policy": "sandbox",
      },
    });
  }
  return new Response(formatThesisMarkdown(thesis, extras), {
    headers: {
      ...apiHeaders(startedAt),
      "Content-Type": "text/markdown; charset=utf-8",
      "Content-Disposition": `attachment; filename="kanon-${safeSlug}-memo.md"`,
      "X-Content-Type-Options": "nosniff",
    },
  });
}

export async function GET(request: Request, context: RouteContext) {
  const startedAt = performance.now();
  const auth = await requireWorkspaceContext(startedAt);
  if (!auth.ok) return auth.response;
  const rateErr = await checkPersistentRateLimit(
    request,
    EXPORT_RATE_POLICY,
    startedAt,
    auth.user.id,
  );
  if (rateErr) return rateErr;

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

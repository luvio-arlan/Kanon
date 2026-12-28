import { requireWorkspaceContext } from "../../_lib/auth-session";
import { jsonOk } from "../../_lib/http";
import { checkReadRateLimit } from "../../_lib/request-guards";
import { loadLiveQuotes } from "../../mcp/_mcp-pricing";
import { buildCalibrationPayload, loadCalibrationInputs } from "../_calibration";

export const dynamic = "force-dynamic";

export async function GET() {
  const startedAt = performance.now();
  const auth = await requireWorkspaceContext(startedAt);
  if (!auth.ok) return auth.response;
  const rateErr = await checkReadRateLimit(auth.user.id, "portfolio_calibration", startedAt);
  if (rateErr) return rateErr;

  const { theses, reviews } = await auth.withDb((tx) => loadCalibrationInputs(tx, auth.user.id));
  const quotes = await loadLiveQuotes(
    auth.withDb,
    auth.user.id,
    undefined,
    theses.filter((t) => t.status === "active").map((t) => t.ticker),
  );
  return jsonOk(buildCalibrationPayload(theses, reviews, quotes), startedAt);
}

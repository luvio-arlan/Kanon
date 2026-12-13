import { FEEDBACK_BODY_MAX_BYTES, FeedbackNoteRequestSchema, feedbackBodyBytes } from "@kanon/core";
import { createFeedbackNote } from "@kanon/core/db";
import { requireWorkspaceContext } from "../_lib/auth-session";
import { jsonError, jsonOk, readValidatedBody } from "../_lib/http";
import { checkPrincipalRateLimit, verifySameOrigin } from "../_lib/request-guards";

export const dynamic = "force-dynamic";

const FEEDBACK_RATE_POLICY = {
  bucket: "feedback_notes",
  maxRequests: 20,
  windowMs: 10 * 60 * 1000,
};

export async function POST(request: Request) {
  const startedAt = performance.now();
  const csrfErr = verifySameOrigin(request, startedAt);
  if (csrfErr) return csrfErr;
  const auth = await requireWorkspaceContext(startedAt);
  if (!auth.ok) return auth.response;
  const rateErr = await checkPrincipalRateLimit(auth.user.id, FEEDBACK_RATE_POLICY, startedAt);
  if (rateErr) return rateErr;
  const parsed = await readValidatedBody(
    request,
    startedAt,
    FeedbackNoteRequestSchema,
    "记录内容不完整。",
    2 * FEEDBACK_BODY_MAX_BYTES,
  );
  if (!parsed.ok) return parsed.response;
  if (feedbackBodyBytes(parsed.data.body) > FEEDBACK_BODY_MAX_BYTES) {
    return jsonError("内容超过 4 KB。", 413, startedAt, "PAYLOAD_TOO_LARGE");
  }
  const note = await auth.withDb((tx) =>
    createFeedbackNote(tx, { userId: auth.user.id, ...parsed.data }),
  );
  return jsonOk(note, startedAt, 201);
}

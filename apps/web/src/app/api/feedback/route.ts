import { FEEDBACK_BODY_MAX_BYTES, FeedbackNoteRequestSchema, feedbackBodyBytes } from "@kanon/core";
import { createFeedbackNote } from "@kanon/core/db";
import { requireWorkspaceContext } from "../_lib/auth-session";
import { formatZodError, jsonError, jsonOk, readJsonBody } from "../_lib/http";
import { checkPrincipalRateLimit, verifySameOrigin } from "../_lib/request-guards";

export const dynamic = "force-dynamic";

const FEEDBACK_RATE_POLICY = {
  bucket: "feedback_notes",
  maxRequests: 20,
  windowMs: 10 * 60 * 1000,
};

/** WP2 friction log: one note per call, bound to the signed-in tenant. */
export async function POST(request: Request) {
  const startedAt = performance.now();
  const csrfErr = verifySameOrigin(request, startedAt);
  if (csrfErr) return csrfErr;
  const auth = await requireWorkspaceContext(startedAt);
  if (!auth.ok) return auth.response;
  const rateErr = await checkPrincipalRateLimit(auth.user.id, FEEDBACK_RATE_POLICY, startedAt);
  if (rateErr) return rateErr;
  const body = await readJsonBody(request, startedAt, 2 * FEEDBACK_BODY_MAX_BYTES);
  if (!body.ok) return body.response;
  const parsed = FeedbackNoteRequestSchema.safeParse(body.data);
  if (!parsed.success) {
    return jsonError(formatZodError(parsed.error, "记录内容不完整。"), 400, startedAt, "INVALID");
  }
  if (feedbackBodyBytes(parsed.data.body) > FEEDBACK_BODY_MAX_BYTES) {
    return jsonError("内容超过 4 KB。", 413, startedAt, "PAYLOAD_TOO_LARGE");
  }
  const note = await auth.withDb((tx) =>
    createFeedbackNote(tx, { userId: auth.user.id, ...parsed.data }),
  );
  return jsonOk(note, startedAt, 201);
}

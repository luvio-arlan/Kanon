import crypto from "node:crypto";
import { asc, eq } from "drizzle-orm";
import { templateRoutePath } from "../../../contracts/ops";
import type { FeedbackContext } from "../../../contracts/ops/feedback-contracts";
import type { KanonDb } from "../../bootstrap";
import { feedbackNotesTable, usersTable } from "../../schema";

export interface CreateFeedbackNoteInput {
  userId: string;
  route: string;
  body: string;
  context: FeedbackContext;
}

/** Inserts one friction note for the tenant bound to `db` (RLS enforces `user_id`). */
export async function createFeedbackNote(
  db: KanonDb,
  input: CreateFeedbackNoteInput,
): Promise<{ id: string; createdAt: string }> {
  const id = `fb_${crypto.randomUUID()}`;
  const createdAt = new Date();
  await db.insert(feedbackNotesTable).values({
    id,
    userId: input.userId,
    route: templateRoutePath(input.route.trim()),
    body: input.body.trim(),
    contextJson: input.context,
    createdAt,
  });
  return { id, createdAt: createdAt.toISOString() };
}

export interface OpenFeedbackNote {
  id: string;
  route: string;
  body: string;
  context: FeedbackContext;
  author: string;
  createdAt: Date;
}

/** System context only (`feedback_export`): every open note across tenants, oldest first. */
export async function listOpenFeedbackNotes(db: KanonDb): Promise<OpenFeedbackNote[]> {
  const rows = await db
    .select({
      id: feedbackNotesTable.id,
      route: feedbackNotesTable.route,
      body: feedbackNotesTable.body,
      context: feedbackNotesTable.contextJson,
      userId: feedbackNotesTable.userId,
      displayName: usersTable.displayName,
      createdAt: feedbackNotesTable.createdAt,
    })
    .from(feedbackNotesTable)
    .leftJoin(usersTable, eq(usersTable.id, feedbackNotesTable.userId))
    .where(eq(feedbackNotesTable.status, "open"))
    .orderBy(asc(feedbackNotesTable.createdAt), asc(feedbackNotesTable.id));
  return rows.map(({ userId, displayName, ...rest }) => ({
    ...rest,
    author: displayName ?? userId,
  }));
}

function formatContextLine(note: OpenFeedbackNote): string {
  const ctx = note.context;
  const parts = [
    note.createdAt.toISOString().slice(0, 16).replace("T", " "),
    note.author,
    ctx.thesisId ? `标的 \`${ctx.thesisId}\`` : null,
    ctx.step ? `Step ${ctx.step}` : null,
    `构建 \`${ctx.buildId || "unknown"}\``,
    `视口 ${ctx.viewport.width}×${ctx.viewport.height}`,
    `\`${note.id}\``,
  ];
  return parts.filter(Boolean).join(" · ");
}

function quoteBody(body: string): string {
  return body
    .split(/\r?\n/)
    .map((line) => (line.trim() ? `  > ${line}` : "  >"))
    .join("\n");
}

/** Weekly triage sheet: open notes grouped by route (largest group first), each with its context. */
export function renderFeedbackMarkdown(
  notes: readonly OpenFeedbackNote[],
  generatedAt: Date,
): string {
  const groups = new Map<string, OpenFeedbackNote[]>();
  for (const note of notes) {
    const bucket = groups.get(note.route) ?? [];
    bucket.push(note);
    groups.set(note.route, bucket);
  }
  const ordered = [...groups.entries()].sort(
    ([ra, a], [rb, b]) => b.length - a.length || ra.localeCompare(rb),
  );
  const lines = [
    "# KANON 摩擦日志 · open",
    "",
    `${generatedAt.toISOString()} · ${notes.length} 条 · ${ordered.length} 个路由`,
  ];
  for (const [route, items] of ordered) {
    lines.push("", `## \`${route}\` · ${items.length}`, "");
    for (const note of items) {
      lines.push(`- ${formatContextLine(note)}`, quoteBody(note.body));
    }
  }
  return `${lines.join("\n")}\n`;
}

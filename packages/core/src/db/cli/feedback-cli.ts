import {
  listOpenFeedbackNotes,
  renderFeedbackMarkdown,
} from "../repositories/ops/feedback-notes-store";
import { withSystemContext } from "../repositories/security/tenant-context";
import { failCli, openCliDb } from "./open-cli-db";

/**
 * `pnpm feedback:export > friction.md`
 * Reads every open friction note in system context (`feedback_export`) through DATABASE_URL_MIGRATE
 * (production) or the local PGlite at KANON_DATA_DIR, and prints Markdown grouped by route.
 */
async function main() {
  const { db, close } = await openCliDb("feedback:export");
  try {
    const notes = await withSystemContext(db, "feedback_export", listOpenFeedbackNotes);
    process.stdout.write(renderFeedbackMarkdown(notes, new Date()));
  } catch (err) {
    failCli("feedback:export", err instanceof Error ? err.message : String(err));
  } finally {
    await close();
  }
}

void main();

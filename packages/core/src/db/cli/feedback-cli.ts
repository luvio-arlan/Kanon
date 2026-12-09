import {
  listOpenFeedbackNotes,
  renderFeedbackMarkdown,
} from "../repositories/ops/feedback-notes-store";
import { withSystemContext } from "../repositories/security/tenant-context";
import { failCli, openCliDb } from "./open-cli-db";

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

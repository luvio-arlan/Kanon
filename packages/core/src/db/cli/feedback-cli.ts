import {
  listOpenFeedbackNotes,
  renderFeedbackMarkdown,
} from "../repositories/ops/feedback-notes-store";
import { listUsageSummary, renderUsageMarkdown } from "../repositories/ops/usage-counters-store";
import { withSystemContext } from "../repositories/security/tenant-context";
import { failCli, openCliDb } from "./open-cli-db";

async function main() {
  const { db, close } = await openCliDb("feedback:export");
  try {
    const now = new Date();
    const notes = await withSystemContext(db, "feedback_export", listOpenFeedbackNotes);
    const usage = await withSystemContext(db, "usage_export", (tx) => listUsageSummary(tx, now));
    process.stdout.write(renderFeedbackMarkdown(notes, now) + renderUsageMarkdown(usage));
  } catch (err) {
    failCli("feedback:export", err instanceof Error ? err.message : String(err));
  } finally {
    await close();
  }
}

void main();

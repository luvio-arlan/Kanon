import type { ThesisDetail } from "@kanon/core";
import {
  createDemoAccount,
  getSecSnapshotForUser,
  getThesisById,
  type KanonDb,
  listQuarterlyReviews,
  listThesisRevisions,
  saveAgentRun,
  saveIntakeExtraction,
  seedDemoWorkspace,
  upsertCopilotOutput,
  withSystemContext,
} from "@kanon/core/db";
import { streamResearchAgent } from "../agent/run-research-agent";
import { runThesisCopilot } from "../copilot/run-copilot";
import { extractVerifiableDocumentIntake } from "../intake";
import { DEMO_INTAKE_DOCS } from "./demo-intake";

export interface DemoSeedSummary {
  userId: string;
  phone: string;
  thesisIds: string[];
  icRuns: number;
  alerts: number;
}

type SecSnapshot = Awaited<ReturnType<typeof getSecSnapshotForUser>>;

/** Runs the real IC Agent with the deterministic local engine so the demo never depends on an API key. */
async function recordLocalIcRun(tx: KanonDb, thesis: ThesisDetail, secSnapshot: SecSnapshot) {
  const [reviews, revisions] = await Promise.all([
    listQuarterlyReviews(tx, thesis.id),
    listThesisRevisions(tx, thesis.id),
  ]);
  const events = streamResearchAgent({ thesis, secSnapshot, reviews, revisions, localOnly: true });
  for await (const event of events) {
    if (event.type !== "briefing_ready") continue;
    await saveAgentRun(tx, {
      thesisId: thesis.id,
      engine: event.briefing.engine,
      briefing: event.briefing,
    });
    return true;
  }
  return false;
}

async function recordLocalCopilot(tx: KanonDb, thesis: ThesisDetail, secSnapshot: SecSnapshot) {
  for (const action of ["investment_memo", "red_team"] as const) {
    const result = await runThesisCopilot({ action, thesis, secSnapshot, localOnly: true });
    await upsertCopilotOutput(tx, thesis.id, {
      action: result.action,
      engine: result.engine,
      payload: result.data,
    });
  }
}

async function recordDemoIntake(tx: KanonDb, thesis: ThesisDetail) {
  const doc = DEMO_INTAKE_DOCS[thesis.ticker];
  if (!doc) return;
  const extracted = extractVerifiableDocumentIntake({
    ...doc,
    authorized: true,
    allowOutboundLlm: false,
  });
  await saveIntakeExtraction(tx, {
    thesisId: thesis.id,
    title: doc.title,
    sourceKind: doc.sourceKind,
    docVersion: doc.docVersion,
    authorized: true,
    llmOutboundAllowed: false,
    pageCount: extracted.pageCount,
    excerpt: extracted.excerpt,
    candidates: extracted.candidates,
  });
}

async function runDemoEngines(tx: KanonDb, thesisId: string, userId: string) {
  const thesis = await getThesisById(tx, thesisId, userId);
  if (!thesis) return false;
  const secSnapshot = await getSecSnapshotForUser(tx, thesis.ticker, userId);
  await recordDemoIntake(tx, thesis);
  await recordLocalCopilot(tx, thesis, secSnapshot);
  return recordLocalIcRun(tx, thesis, secSnapshot);
}

/** `pnpm demo:seed`: demo login + three complete dossiers + ledger + reviews + discipline + AI records. */
export async function seedDemoAccount(
  db: KanonDb,
  input: { phone: string; password: string; now?: Date },
): Promise<DemoSeedSummary> {
  const { userId, phone } = await withSystemContext(db, "auth_bootstrap", (tx) =>
    createDemoAccount(tx, input),
  );
  return withSystemContext(db, "demo_seed", async (tx) => {
    const workspace = await seedDemoWorkspace(tx, userId, input.now);
    let icRuns = 0;
    for (const thesisId of workspace.thesisIds) {
      if (await runDemoEngines(tx, thesisId, userId)) icRuns += 1;
    }
    return { userId, phone, ...workspace, icRuns };
  });
}

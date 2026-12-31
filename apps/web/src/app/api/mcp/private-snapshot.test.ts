import assert from "node:assert/strict";
import { test } from "node:test";
import { getStaticSampleDossier, DEFAULT_WORKSPACE_USER_ID as userId } from "@kanon/core";
import { createThesis, saveAgentRun, upsertUserSecOverride } from "@kanon/core/db";
import { createMemoryKanonDb } from "@kanon/core/testing";
import { executeMcpToolCall } from "./_mcp-tools";

test("keeps private adopted financials and derived verdicts out of MCP dossier and standalone tools", async () => {
  const { db, close } = await createMemoryKanonDb();
  try {
    const ticker = "FSEL";
    const thesis = await createThesis(
      db,
      { ticker, companyName: "Evidence", sectorTag: "Tech", currentPrice: 110 },
      userId,
    );
    const sample = getStaticSampleDossier("nvda")?.secSnapshot;
    assert.ok(sample);
    const snapshot = {
      ...sample,
      ticker,
      annuals: sample.annuals.map((r) => ({ ...r, localOnly: true as const })),
    };
    await upsertUserSecOverride(db, userId, snapshot);
    await saveAgentRun(db, {
      thesisId: thesis.id,
      engine: "grounded-local",
      briefing: {
        localOnly: true,
        ticker,
        engine: "grounded-local",
        convictionScore: 20,
        verdict: "restricted internal verdict",
        bullSynthesis: "internal positives",
        bearCritique: "internal negatives",
        accountingCheck: "internal accounting",
        traces: [],
        proposals: [],
      },
    });
    const dossier = await executeMcpToolCall(db, userId, "get_thesis_dossier", { ticker });
    assert.ok(!dossier.isError);
    assert.equal((dossier.payload as { secForensics: unknown }).secForensics, null);
    assert.equal((dossier.payload as { secQuality: unknown }).secQuality, null);
    assert.equal((dossier.payload as { latestAgentBriefing: unknown }).latestAgentBriefing, null);
    const standalone = await executeMcpToolCall(db, userId, "get_sec_forensics", { ticker });
    assert.equal(standalone.isError, true);
    assert.match(JSON.stringify(standalone.payload), /仅限本地/);
  } finally {
    await close();
  }
});

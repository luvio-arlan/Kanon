import { calculateResearchReadiness } from "@kanon/core";
import {
  DemoAccountExistsError,
  getThesisById,
  type KanonDb,
  listAgentRuns,
  listCopilotOutputs,
  listForecasts,
  listInboxItems,
  listPortfolioAccounts,
  listPortfolioPositions,
  listQuarterlyReviews,
  listResearchNotes,
  listTheses,
  listThesisIntake,
  verifyUserCredentials,
  withSystemContext,
  withTenantContext,
} from "@kanon/core/db";
import { createMemoryKanonDb } from "@kanon/core/testing";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { type DemoSeedSummary, seedDemoAccount } from "./seed-demo";

const PHONE = "13800000001";
const PASSWORD = "Demo-test-pass-7";
const ADVICE_RE = /建议买入|建议卖出|加仓|清仓/;

describe("pnpm demo:seed on a clean database", () => {
  let db: KanonDb;
  let close: () => Promise<void>;
  let summary: DemoSeedSummary;
  const asDemo = <T>(fn: (tx: KanonDb) => Promise<T>) => withTenantContext(db, summary.userId, fn);

  beforeAll(async () => {
    // A hosted key in the environment must not be used: demo records come from the local engine.
    vi.stubEnv("OPENAI_API_KEY", "sk-demo-should-not-be-called");
    const mem = await createMemoryKanonDb({ enforceRls: true });
    db = mem.db;
    close = mem.close;
    summary = await seedDemoAccount(db, { phone: PHONE, password: PASSWORD });
  });

  afterAll(async () => {
    vi.unstubAllEnvs();
    await close();
  });

  it("creates a regular member login that can sign in", async () => {
    const user = await withSystemContext(db, "auth_bootstrap", (tx) =>
      verifyUserCredentials(tx, { phone: PHONE, password: PASSWORD }),
    );
    expect(user?.id).toBe(summary.userId);
    expect(user?.role).toBe("member");
    await expect(seedDemoAccount(db, { phone: PHONE, password: PASSWORD })).rejects.toBeInstanceOf(
      DemoAccountExistsError,
    );
  });

  it("provisions MU, NVDA and TSM with all five canvas steps complete", async () => {
    const theses = await asDemo((tx) => listTheses(tx, summary.userId));
    expect(theses.map((t) => t.ticker).sort()).toEqual(["MU", "NVDA", "TSM"]);
    for (const thesis of theses) {
      expect(calculateResearchReadiness(thesis).completedCount).toBe(5);
    }
  });

  it("fills every demo surface for each dossier, with AI records from the local engine", async () => {
    expect(summary.icRuns).toBe(3);
    for (const thesisId of summary.thesisIds) {
      const [thesis, runs, outputs, intake, notes, reviews, forecasts] = await asDemo((tx) =>
        Promise.all([
          getThesisById(tx, thesisId, summary.userId),
          listAgentRuns(tx, thesisId, 5),
          listCopilotOutputs(tx, thesisId),
          listThesisIntake(tx, thesisId),
          listResearchNotes(tx, thesisId),
          listQuarterlyReviews(tx, thesisId),
          listForecasts(tx, summary.userId, thesisId),
        ]),
      );
      expect(thesis?.lastReviewedAt).toContain("季度复盘");
      expect(runs).toHaveLength(1);
      expect(runs[0]?.engine).toBe("grounded-local");
      expect(runs[0]?.fallbackReason).toBeNull();
      expect(outputs.map((o) => o.action).sort()).toEqual(["investment_memo", "red_team"]);
      expect(outputs.every((o) => o.engine === "grounded-local")).toBe(true);
      expect(intake.documents).toHaveLength(1);
      expect(intake.candidates.length).toBeGreaterThan(0);
      expect(notes.length).toBeGreaterThan(0);
      expect(reviews).toHaveLength(1);
      expect(forecasts).toHaveLength(1);
      expect(forecasts[0]?.resolvedAt).toBeNull();
    }
  });

  it("records a zero-leverage ledger and fact-only discipline alerts", async () => {
    const [account] = await asDemo((tx) => listPortfolioAccounts(tx, summary.userId));
    expect(account).toBeDefined();
    const positions = await asDemo((tx) => listPortfolioPositions(tx, account?.id ?? ""));
    expect(positions.map((p) => p.ticker).sort()).toEqual(["MU", "NVDA", "TSM"]);
    const inbox = await asDemo((tx) => listInboxItems(tx, summary.userId, 50));
    expect(inbox.length).toBe(summary.alerts);
    for (const item of inbox) expect(`${item.title}\n${item.body}`).not.toMatch(ADVICE_RE);
  });

  it("keeps the demo data invisible to other tenants", async () => {
    const leaked = await withTenantContext(db, "usr-someone-else", (tx) =>
      listTheses(tx, summary.userId),
    );
    expect(leaked).toHaveLength(0);
  });
});

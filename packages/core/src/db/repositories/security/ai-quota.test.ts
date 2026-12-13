import { randomBytes } from "node:crypto";
import { sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { createMemoryKanonDb, type KanonDb } from "../../client";
import {
  resolveUserAiCredential,
  summarizeMonthlyAiUsage,
  upsertUserAiCredential,
} from "./ai-credentials-and-usage-store";
import {
  countHostedAiCallsToday,
  recordAiUsage,
  releaseHostedAiReservation,
  reserveHostedAiCall,
} from "./ai-usage-ledger-store";

const base = {
  userId: "u-quota",
  route: "/api/ai/agent",
  model: "m",
  promptTokens: 0,
  completionTokens: 0,
  costUsd: 0,
};

describe("V2-2 hosted AI quota counter (G41)", () => {
  let db: KanonDb;
  let close: () => Promise<void>;

  beforeAll(async () => {
    const mem = await createMemoryKanonDb();
    db = mem.db;
    close = mem.close;
  });

  afterAll(async () => {
    await close();
  });

  it("respects preferred provider order without using another tenant’s credentials", async () => {
    vi.stubEnv("KANON_CREDENTIALS_MASTER_KEY", randomBytes(32).toString("base64"));
    try {
      for (const provider of ["openai", "gemini"])
        await upsertUserAiCredential(db, {
          userId: "u-quota",
          provider,
          apiKey: randomBytes(32).toString("hex"),
        });
      expect((await resolveUserAiCredential(db, "u-quota", ["gemini", "openai"]))?.provider).toBe(
        "gemini",
      );
      expect(
        (await resolveUserAiCredential(db, "u-quota", ["anthropic", "openai"]))?.provider,
      ).toBe("openai");
      expect(await resolveUserAiCredential(db, "u-other", ["openai"])).toBeUndefined();
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it("counts only hosted model calls: BYOK and grounded-local runs never consume the hosted quota", async () => {
    await recordAiUsage(db, { ...base, provider: "vercel-ai-sdk", keySource: "hosted" });
    await recordAiUsage(db, { ...base, provider: "vercel-ai-sdk", keySource: "hosted" });
    await recordAiUsage(db, { ...base, provider: "grounded-local", keySource: "hosted" });
    await recordAiUsage(db, { ...base, provider: "anthropic", keySource: "byok" });
    await recordAiUsage(db, {
      ...base,
      userId: "u-other",
      provider: "vercel-ai-sdk",
      keySource: "hosted",
    });
    expect(await countHostedAiCallsToday(db, "u-quota")).toBe(2);
  });

  it("never admits more concurrent hosted calls than the daily limit", async () => {
    const reserve = () =>
      db.transaction((tx) =>
        reserveHostedAiCall(tx, { userId: "u-race", route: "/api/ai/agent", dailyLimit: 3 }),
      );
    const admitted = await Promise.all(Array.from({ length: 8 }, reserve));
    expect(admitted.filter(Boolean)).toHaveLength(3);
    expect(await countHostedAiCallsToday(db, "u-race")).toBe(3);
  });

  it("turns a reservation into the metered row and frees it when no model ran", async () => {
    const userId = "u-claim";
    const reserve = () => reserveHostedAiCall(db, { userId, route: "r", dailyLimit: 2 });
    expect(await reserve()).toBe(true);
    await recordAiUsage(db, {
      ...base,
      userId,
      provider: "gemini",
      promptTokens: 40,
      keySource: "hosted",
    });
    expect(await countHostedAiCallsToday(db, userId)).toBe(1);
    expect(await summarizeMonthlyAiUsage(db, userId)).toMatchObject({ calls: 1, promptTokens: 40 });
    expect(await reserve()).toBe(true);
    expect(await reserve()).toBe(false);
    await releaseHostedAiReservation(db, userId);
    expect(await countHostedAiCallsToday(db, userId)).toBe(1);
    expect(await reserve()).toBe(true);
  });

  it("stops counting reservations abandoned by crashed requests", async () => {
    const userId = "u-stale";
    expect(await reserveHostedAiCall(db, { userId, route: "r", dailyLimit: 1 })).toBe(true);
    await db.execute(
      sql`UPDATE ai_usage SET created_at = now() - interval '20 minutes' WHERE user_id = ${userId}`,
    );
    expect(await countHostedAiCallsToday(db, userId)).toBe(0);
    expect(await reserveHostedAiCall(db, { userId, route: "r", dailyLimit: 1 })).toBe(true);
  });
});

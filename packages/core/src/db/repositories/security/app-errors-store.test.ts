import { sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createMemoryKanonDb, type KanonDb } from "../../client";
import { countRecurringJobErrors, recordAppErrorEvent } from "./app-errors-store";

const SYNC_FAILURE = {
  source: "job" as const,
  route: "/api/internal/jobs/tick",
  code: "sync_sec",
  message: "SEC EDGAR 披露索引格式异常，已保留本地缓存。",
};

describe("countRecurringJobErrors", () => {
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

  it("flags a job error that repeats across days and still failed in the latest tick", async () => {
    const yesterday = new Date(Date.now() - 86_400_000).toISOString().slice(0, 10);
    await recordAppErrorEvent(db, { ...SYNC_FAILURE, day: yesterday });
    await db.execute(
      sql`UPDATE app_error_events SET last_seen_at = NOW() - INTERVAL '1 day' WHERE day = ${yesterday}`,
    );
    const tickBeforeFailure = new Date(Date.now() - 60_000).toISOString();
    expect(await countRecurringJobErrors(db, tickBeforeFailure)).toBe(0);
    await recordAppErrorEvent(db, SYNC_FAILURE);
    expect(await countRecurringJobErrors(db, tickBeforeFailure)).toBe(1);
    const laterCleanTick = new Date(Date.now() + 60_000).toISOString();
    expect(await countRecurringJobErrors(db, laterCleanTick)).toBe(0);
    expect(await countRecurringJobErrors(db, null)).toBe(0);
  });
});

import { drizzle as drizzlePostgres } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { closeKanonDb, getKanonDb, type KanonDb } from "../client";
import * as schema from "../schema";

/** Exits the CLI with a single tagged stderr line. */
export function failCli(tag: string, message: string): never {
  process.stderr.write(`[kanon ${tag}] ${message}\n`);
  process.exit(1);
}

/**
 * Opens the database for operator CLIs: DATABASE_URL_MIGRATE (production, direct owner URL) or the
 * local PGlite at KANON_DATA_DIR. The returned `close` must run before exit to release the PGlite lock.
 */
export async function openCliDb(tag: string): Promise<{ db: KanonDb; close: () => Promise<void> }> {
  const url = process.env.DATABASE_URL_MIGRATE?.trim();
  if (url) {
    if (!URL.canParse(url)) failCli(tag, "DATABASE_URL_MIGRATE is not a valid postgres:// URL.");
    const sqlClient = postgres(url, { prepare: false, max: 1, connect_timeout: 15 });
    return {
      db: drizzlePostgres(sqlClient, { schema }),
      close: () => sqlClient.end({ timeout: 5 }),
    };
  }
  if (!process.env.KANON_DATA_DIR?.trim()) {
    failCli(tag, "Set DATABASE_URL_MIGRATE (production) or KANON_DATA_DIR (local PGlite).");
  }
  delete process.env.DATABASE_URL;
  return { db: await getKanonDb(), close: closeKanonDb };
}

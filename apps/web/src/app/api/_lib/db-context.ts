import {
  getKanonDb,
  type KanonDb,
  type SystemDbReason,
  withSystemContext,
  withTenantContext,
} from "@kanon/core/db";

export async function withUserDb<T>(
  userId: string,
  fn: (tx: KanonDb) => Promise<T>,
  requestId?: string,
): Promise<T> {
  const db = await getKanonDb();
  return withTenantContext(db, userId, fn, requestId);
}

export async function withSystemDb<T>(
  reason: SystemDbReason,
  fn: (tx: KanonDb) => Promise<T>,
  requestId?: string,
): Promise<T> {
  const db = await getKanonDb();
  return withSystemContext(db, reason, fn, requestId);
}

import crypto from "node:crypto";
import { and, desc, eq, sql } from "drizzle-orm";
import {
  EARNINGS_DELTA_FORMULA_VERSION,
  type EarningsDeltaOpenOrUpdateInput,
  type EarningsDeltaRecord,
  type EarningsDeltaSignInput,
} from "../../../contracts/earnings";
import type { KanonDb } from "../../bootstrap";
import { runInTransaction } from "../../client";
import { earningsDeltasTable } from "../../schema";
import { appendAuditLog } from "../enterprise/audit-and-restricted-store";
import { getThesisAccess, hasThesisCapability, type ThesisAccess } from "../thesis/thesis-access";
import { getThesisById } from "../thesis-queries";
import {
  buildDeltaUpdatePatch,
  buildPreSnapshotFromThesis,
  buildRevisionEntry,
  buildSignWritePayload,
  computePostDelta,
  mapEarningsDeltaRow,
} from "./earnings-delta/builders";
import {
  computeEventLockKey,
  EarningsDeltaError,
  type EarningsDeltaRow,
  isPgUniqueViolation,
} from "./earnings-delta/helpers";
import {
  applyEarningsHypothesisUpdates,
  checkOpenReplayAndStage,
  checkSignReplayAndPreconditions,
  loadFrozenPreForecasts,
} from "./earnings-delta/tx-helpers";

export { EarningsDeltaError } from "./earnings-delta/helpers";

const ed = earningsDeltasTable;

async function requireWrite(tx: KanonDb, thesisId: string, userId: string): Promise<ThesisAccess> {
  const access = await getThesisAccess(tx, thesisId, userId);
  if (!access) throw new EarningsDeltaError("NOT_FOUND", "标的研究不存在或无访问权限。", 404);
  if (!hasThesisCapability(access, "write")) {
    throw new EarningsDeltaError("FORBIDDEN", "当前角色无权修改财报变更单。", 403);
  }
  return access;
}

async function updateExistingDeltaInTx(
  tx: KanonDb,
  existing: EarningsDeltaRow,
  thesisId: string,
  userId: string,
  input: EarningsDeltaOpenOrUpdateInput,
): Promise<{ delta: EarningsDeltaRecord; created: false; idempotentReplay: boolean }> {
  const precheck = checkOpenReplayAndStage(existing, userId, input);
  if (precheck.replay) return { delta: precheck.delta, created: false, idempotentReplay: true };
  const now = new Date();
  const rev = buildRevisionEntry(input, userId, now.toISOString());
  const [updated] = await tx
    .update(ed)
    .set(buildDeltaUpdatePatch(existing, input, rev, now))
    .where(and(eq(ed.id, existing.id), eq(ed.thesisId, thesisId)))
    .returning();
  if (!updated) throw new EarningsDeltaError("NOT_FOUND", "财报变更单不存在。", 404);
  return { delta: mapEarningsDeltaRow(updated), created: false, idempotentReplay: false };
}

async function insertNewDeltaInTx(
  tx: KanonDb,
  access: ThesisAccess,
  thesisId: string,
  userId: string,
  input: EarningsDeltaOpenOrUpdateInput,
): Promise<{ delta: EarningsDeltaRecord; created: true; idempotentReplay: false }> {
  const now = new Date();
  const [thesis, frozenItems] = await Promise.all([
    getThesisById(tx, thesisId),
    loadFrozenPreForecasts(tx, {
      thesisId,
      access,
      fiscalYear: input.fiscalYear,
      fiscalPeriod: input.fiscalPeriod,
    }),
  ]);
  if (!thesis) throw new EarningsDeltaError("NOT_FOUND", "标的研究不存在。", 404);
  const preSnapshot = buildPreSnapshotFromThesis(thesis, frozenItems, now.toISOString());
  const [inserted] = await tx
    .insert(ed)
    .values({
      id: `ed_${crypto.randomUUID()}`,
      thesisId,
      fiscalYear: input.fiscalYear,
      fiscalPeriod: input.fiscalPeriod,
      status: "open",
      latestStage: input.stage,
      preSnapshotJson: preSnapshot,
      revisionsJson: [buildRevisionEntry(input, userId, now.toISOString())],
      comparisonsJson: input.comparisons ?? [],
      postDeltaJson: computePostDelta(input.postDelta, preSnapshot.priorBaseTarget),
      formulaVersion: EARNINGS_DELTA_FORMULA_VERSION,
      openIdempotencyKey: input.idempotencyKey,
      createdBy: userId,
      createdAt: now,
      updatedAt: now,
    })
    .returning();
  if (!inserted) throw new EarningsDeltaError("NOT_FOUND", "财报变更单创建失败。", 404);
  return { delta: mapEarningsDeltaRow(inserted), created: true, idempotentReplay: false };
}

export async function listEarningsDeltas(
  db: KanonDb,
  thesisId: string,
): Promise<EarningsDeltaRecord[]> {
  const rows = await db
    .select()
    .from(ed)
    .where(eq(ed.thesisId, thesisId))
    .orderBy(desc(ed.fiscalYear), desc(ed.updatedAt));
  return rows.map(mapEarningsDeltaRow);
}

export async function openOrUpdateEarningsDelta(
  db: KanonDb,
  params: { thesisId: string; userId: string; input: EarningsDeltaOpenOrUpdateInput },
): Promise<{ delta: EarningsDeltaRecord; created: boolean; idempotentReplay: boolean }> {
  const { thesisId, userId, input } = params;
  return runInTransaction(db, async (tx) => {
    const access = await requireWrite(tx, thesisId, userId);
    const lockKey = computeEventLockKey(thesisId, input.fiscalYear, input.fiscalPeriod);
    await tx.execute(sql`SELECT pg_advisory_xact_lock(${lockKey})`);
    const [existing] = await tx
      .select()
      .from(ed)
      .where(
        and(
          eq(ed.thesisId, thesisId),
          eq(ed.fiscalYear, input.fiscalYear),
          eq(ed.fiscalPeriod, input.fiscalPeriod),
        ),
      )
      .for("update")
      .limit(1);
    return existing
      ? updateExistingDeltaInTx(tx, existing, thesisId, userId, input)
      : insertNewDeltaInTx(tx, access, thesisId, userId, input);
  });
}

async function lockSignTarget(
  tx: KanonDb,
  thesisId: string,
  userId: string,
  input: EarningsDeltaSignInput,
): Promise<
  { replay: true; delta: EarningsDeltaRecord } | { replay: false; existing: EarningsDeltaRow }
> {
  const [periodMeta] = await tx
    .select({ fiscalYear: ed.fiscalYear, fiscalPeriod: ed.fiscalPeriod })
    .from(ed)
    .where(and(eq(ed.id, input.deltaId), eq(ed.thesisId, thesisId)))
    .limit(1);
  if (!periodMeta) throw new EarningsDeltaError("NOT_FOUND", "财报变更单不存在。", 404);
  const lockKey = computeEventLockKey(thesisId, periodMeta.fiscalYear, periodMeta.fiscalPeriod);
  await tx.execute(sql`SELECT pg_advisory_xact_lock(${lockKey})`);
  const [existing] = await tx
    .select()
    .from(ed)
    .where(and(eq(ed.id, input.deltaId), eq(ed.thesisId, thesisId)))
    .for("update")
    .limit(1);
  if (!existing) throw new EarningsDeltaError("NOT_FOUND", "财报变更单不存在。", 404);
  const precheck = checkSignReplayAndPreconditions(existing, userId, input);
  if (precheck.replay) return precheck;
  const [collision] = await tx
    .select({ id: ed.id })
    .from(ed)
    .where(and(eq(ed.thesisId, thesisId), eq(ed.signIdempotencyKey, input.idempotencyKey)))
    .limit(1);
  if (collision && collision.id !== input.deltaId) {
    throw new EarningsDeltaError("ALREADY_SIGNED", "幂等键已被另一变更单使用。", 409);
  }
  return { replay: false, existing };
}

async function persistSignedRow(
  tx: KanonDb,
  thesisId: string,
  deltaId: string,
  setValues: ReturnType<typeof buildSignWritePayload>["setValues"],
): Promise<EarningsDeltaRow> {
  try {
    const [updated] = await tx
      .update(ed)
      .set(setValues)
      .where(and(eq(ed.id, deltaId), eq(ed.thesisId, thesisId)))
      .returning();
    if (!updated) throw new EarningsDeltaError("NOT_FOUND", "财报变更单不存在。", 404);
    return updated;
  } catch (err) {
    if (isPgUniqueViolation(err)) {
      throw new EarningsDeltaError("ALREADY_SIGNED", "幂等键已被另一变更单使用。", 409);
    }
    throw err;
  }
}

export async function signEarningsDelta(
  db: KanonDb,
  params: { thesisId: string; userId: string; input: EarningsDeltaSignInput },
): Promise<{ delta: EarningsDeltaRecord; idempotentReplay: boolean }> {
  const { thesisId, userId, input } = params;
  return runInTransaction(db, async (tx) => {
    const access = await requireWrite(tx, thesisId, userId);
    const target = await lockSignTarget(tx, thesisId, userId, input);
    if (target.replay) return { delta: target.delta, idempotentReplay: true };
    const { existing } = target;
    const post = computePostDelta(
      input.postDelta,
      existing.preSnapshotJson.priorBaseTarget,
      existing.postDeltaJson,
    );
    const appliedHypothesisCount =
      input.applyHypothesisUpdates && post.hypothesisUpdates.length > 0
        ? await applyEarningsHypothesisUpdates(tx, thesisId, userId, post.hypothesisUpdates)
        : 0;
    const bundle = buildSignWritePayload({
      existing,
      thesisId,
      userId,
      input,
      now: new Date(),
      appliedHypothesisCount,
    });
    const updated = await persistSignedRow(tx, thesisId, existing.id, bundle.setValues);
    await appendAuditLog(tx, {
      actorUserId: userId,
      orgId: access.orgId,
      action: "earnings_delta.sign",
      targetType: "earnings_delta",
      targetId: existing.id,
      metadata: bundle.auditMeta,
    });
    return { delta: mapEarningsDeltaRow(updated), idempotentReplay: false };
  });
}

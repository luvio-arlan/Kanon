import { and, asc, desc, eq, inArray } from "drizzle-orm";
import type {
  EarningsDeltaOpenOrUpdateInput,
  EarningsDeltaRecord,
  EarningsDeltaSignInput,
  EarningsFiscalPeriod,
  EarningsHypothesisDelta,
} from "../../../../contracts/earnings";
import type { HypothesisStatus } from "../../../../schemas/thesis";
import type { KanonDb } from "../../../bootstrap";
import { forecastsTable, guidanceCommitmentsTable, hypothesesTable } from "../../../schema";
import { appendHypothesisStatusEvent } from "../../portfolio/hypothesis-events-store";
import type { ThesisAccess } from "../../thesis/thesis-access";
import { mapEarningsDeltaRow } from "./builders";
import {
  computeOpenRequestDigest,
  computeSignRequestDigest,
  EarningsDeltaError,
  type EarningsDeltaRow,
  stageRank,
} from "./helpers";

export async function loadFrozenPreForecasts(
  tx: KanonDb,
  p: {
    thesisId: string;
    access: ThesisAccess;
    fiscalYear: number;
    fiscalPeriod: EarningsFiscalPeriod;
  },
): Promise<Array<{ id: string; label: string }>> {
  const guidances = await tx
    .select({
      id: guidanceCommitmentsTable.id,
      metric: guidanceCommitmentsTable.metric,
      customLabel: guidanceCommitmentsTable.customLabel,
      quote: guidanceCommitmentsTable.quote,
    })
    .from(guidanceCommitmentsTable)
    .where(
      and(
        eq(guidanceCommitmentsTable.thesisId, p.thesisId),
        eq(guidanceCommitmentsTable.status, "confirmed"),
        eq(guidanceCommitmentsTable.targetFiscalYear, p.fiscalYear),
        eq(guidanceCommitmentsTable.targetFiscalPeriod, p.fiscalPeriod),
      ),
    )
    .orderBy(desc(guidanceCommitmentsTable.issuedOn));

  const items = guidances.map((g) => ({
    id: g.id,
    label: g.customLabel?.trim() || `${g.metric} · ${g.quote.slice(0, 60)}`,
  }));
  if (p.access.orgId !== null) return items;

  const forecasts = await tx
    .select({ id: forecastsTable.id, question: forecastsTable.question })
    .from(forecastsTable)
    .where(
      and(eq(forecastsTable.thesisId, p.thesisId), eq(forecastsTable.userId, p.access.ownerUserId)),
    )
    .orderBy(desc(forecastsTable.lockedAt));
  return [...items, ...forecasts.map((f) => ({ id: f.id, label: f.question }))];
}

export function checkOpenReplayAndStage(
  existing: EarningsDeltaRow,
  userId: string,
  input: EarningsDeltaOpenOrUpdateInput,
): { replay: true; delta: EarningsDeltaRecord } | { replay: false } {
  const matchedRev = existing.revisionsJson.find((r) => r.idempotencyKey === input.idempotencyKey);
  if (matchedRev) {
    const digest = computeOpenRequestDigest(input, userId);
    if (matchedRev.requestDigest && matchedRev.requestDigest !== digest) {
      throw new EarningsDeltaError("IDEMPOTENCY_CONFLICT", "相同幂等键提交了不同的修订内容。", 409);
    }
    return { replay: true, delta: mapEarningsDeltaRow(existing) };
  }
  if (existing.openIdempotencyKey === input.idempotencyKey) {
    return { replay: true, delta: mapEarningsDeltaRow(existing) };
  }
  if (stageRank(input.stage) < stageRank(existing.latestStage)) {
    throw new EarningsDeltaError(
      "INVALID_STAGE",
      "不能用更早阶段来源覆盖已录入的更晚阶段财报修订。",
      409,
    );
  }
  if (existing.status === "signed" && stageRank(input.stage) <= stageRank(existing.latestStage)) {
    throw new EarningsDeltaError(
      "ALREADY_SIGNED",
      "该阶段变更单已签字锁定；若 10-Q 或重述发布，请选用更高阶段追加修订。",
      409,
    );
  }
  return { replay: false };
}

export function checkSignReplayAndPreconditions(
  existing: EarningsDeltaRow,
  userId: string,
  input: EarningsDeltaSignInput,
): { replay: true; delta: EarningsDeltaRecord } | { replay: false } {
  const digest = computeSignRequestDigest(input, userId);
  const receipt = existing.signHistoryJson.find((r) => r.idempotencyKey === input.idempotencyKey);
  if (receipt) {
    if (receipt.requestDigest !== digest) {
      throw new EarningsDeltaError("IDEMPOTENCY_CONFLICT", "相同幂等键提交了不同的签字参数。", 409);
    }
    return { replay: true, delta: mapEarningsDeltaRow(existing) };
  }
  if (existing.signIdempotencyKey === input.idempotencyKey) {
    return { replay: true, delta: mapEarningsDeltaRow(existing) };
  }
  if (existing.status === "signed") {
    throw new EarningsDeltaError("ALREADY_SIGNED", "该财报变更单已签字锁定，不可重复签字。", 409);
  }
  if (
    input.expectedRevisionCount !== undefined &&
    input.expectedRevisionCount !== existing.revisionsJson.length
  ) {
    throw new EarningsDeltaError(
      "STALE_REVISION",
      "变更单已追加新阶段修订，请刷新核对后再签字。",
      409,
    );
  }
  return { replay: false };
}

function collectUniqueHypothesisIds(updates: readonly EarningsHypothesisDelta[]): string[] {
  const seen = new Set<string>();
  for (const item of updates) {
    if (seen.has(item.hypothesisId)) {
      throw new EarningsDeltaError(
        "INVALID_HYPOTHESIS",
        "假设变更包含重复或不存在的假设 ID。",
        400,
      );
    }
    seen.add(item.hypothesisId);
  }
  return [...seen].sort();
}

interface HypothesisMutation {
  id: string;
  prevStatus: HypothesisStatus;
  nextStatus: "validated" | "warning";
  nextNote: string;
}

function planHypothesisMutations(
  updates: readonly EarningsHypothesisDelta[],
  byId: ReadonlyMap<string, { id: string; status: HypothesisStatus; note: string }>,
): HypothesisMutation[] {
  const plan: HypothesisMutation[] = [];
  for (const item of updates) {
    if (item.verdict === "unchanged") continue;
    const prevRow = byId.get(item.hypothesisId);
    if (!prevRow) continue;
    const nextStatus = item.verdict === "strengthened" ? "validated" : "warning";
    const nextNote = item.evidence.trim() || prevRow.note;
    if (prevRow.status === nextStatus && nextNote === prevRow.note) continue;
    plan.push({ id: item.hypothesisId, prevStatus: prevRow.status, nextStatus, nextNote });
  }
  return plan;
}

export async function applyEarningsHypothesisUpdates(
  tx: KanonDb,
  thesisId: string,
  userId: string,
  updates: readonly EarningsHypothesisDelta[],
): Promise<number> {
  const sortedIds = collectUniqueHypothesisIds(updates);
  const rows = await tx
    .select({
      id: hypothesesTable.id,
      status: hypothesesTable.status,
      note: hypothesesTable.note,
    })
    .from(hypothesesTable)
    .where(and(eq(hypothesesTable.thesisId, thesisId), inArray(hypothesesTable.id, sortedIds)))
    .orderBy(asc(hypothesesTable.id))
    .for("update");
  if (rows.length !== sortedIds.length) {
    throw new EarningsDeltaError("INVALID_HYPOTHESIS", "假设变更包含重复或不存在的假设 ID。", 400);
  }
  const plan = planHypothesisMutations(updates, new Map(rows.map((r) => [r.id, r])));
  for (const step of plan) {
    await tx
      .update(hypothesesTable)
      .set({ status: step.nextStatus, note: step.nextNote })
      .where(and(eq(hypothesesTable.id, step.id), eq(hypothesesTable.thesisId, thesisId)));
    if (step.prevStatus !== step.nextStatus) {
      await appendHypothesisStatusEvent(tx, {
        thesisId,
        hypothesisId: step.id,
        fromStatus: step.prevStatus,
        toStatus: step.nextStatus,
        source: "quarterly_review",
        actorUserId: userId,
        note: step.nextNote,
      });
    }
  }
  return plan.length;
}

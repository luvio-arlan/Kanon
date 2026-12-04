import { and, eq } from "drizzle-orm";
import type { McpVersionedProposalPayload } from "../../../contracts/workflow-contracts";
import { type KanonDb, runInTransaction } from "../../bootstrap";
import { mcpProposalsTable as proposals } from "../../schema";
import { assertThesisAccess } from "../thesis/thesis-lookups";
import { buildServerThesisSnapshot, canonicalizeJson } from "./ic-snapshot-hash";

interface Submission {
  userId: string;
  thesisId: string;
  ticker: string;
  baseSnapshotHash: string;
  idempotencyKey: string;
  proposal: McpVersionedProposalPayload;
}

function sameProposalPayload(existing: unknown, incoming: McpVersionedProposalPayload): boolean {
  return JSON.stringify(canonicalizeJson(existing)) === JSON.stringify(canonicalizeJson(incoming));
}

function replay(input: Submission, existing: typeof proposals.$inferSelect) {
  if (
    existing.thesisId === input.thesisId &&
    existing.baseSnapshotHash === input.baseSnapshotHash &&
    sameProposalPayload(existing.proposalJson, input.proposal)
  ) {
    return { kind: "deduplicated" as const, proposal: existing };
  }
  return { kind: "idempotency_conflict" as const, proposalId: existing.id };
}

export function submitVersionedMcpProposal(db: KanonDb, input: Submission) {
  return runInTransaction(db, async (tx) => {
    const { userId, thesisId, baseSnapshotHash, idempotencyKey, ticker, proposal } = input;
    if (!(await assertThesisAccess(tx, thesisId, userId, "write")))
      return { kind: "forbidden" as const };
    const lookup = () =>
      tx
        .select()
        .from(proposals)
        .where(and(eq(proposals.userId, userId), eq(proposals.idempotencyKey, idempotencyKey)))
        .limit(1);
    const [existing] = await lookup();
    if (existing) return replay(input, existing);
    const snap = await buildServerThesisSnapshot(tx, thesisId);
    if (!snap) return { kind: "not_found" as const };
    if (snap.snapshotHash !== baseSnapshotHash)
      return { kind: "stale_snapshot" as const, currentSnapshotHash: snap.snapshotHash };
    const [inserted] = await tx
      .insert(proposals)
      .values({
        id: `mcpp_${crypto.randomUUID()}`,
        userId,
        thesisId,
        ticker,
        baseSnapshotHash,
        idempotencyKey,
        proposalJson: proposal,
        status: "pending",
      })
      .onConflictDoNothing({ target: [proposals.userId, proposals.idempotencyKey] })
      .returning();
    if (inserted) return { kind: "created" as const, proposal: inserted };
    const [winner] = await lookup();
    if (!winner) throw new Error("Conflicting proposal no longer exists");
    return replay(input, winner);
  });
}

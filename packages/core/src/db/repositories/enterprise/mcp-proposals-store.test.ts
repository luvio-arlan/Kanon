import { eq } from "drizzle-orm";
import { afterAll, beforeAll, expect, it } from "vitest";
import { DEFAULT_WORKSPACE_USER_ID as owner } from "../../../contracts/auth-contracts";
import { SubmitVersionedProposalArgsSchema } from "../../../contracts/workflow-contracts";
import { createMemoryKanonDb, type KanonDb } from "../../client";
import {
  icApprovalsTable,
  mcpProposalsTable,
  membershipsTable,
  thesesTable,
  valuationScenariosTable,
} from "../../schema";
import { withSystemContext, withTenantContext } from "../security/tenant-context";
import { buildServerThesisSnapshot } from "./ic-snapshot-hash";
import { submitVersionedMcpProposal } from "./mcp-proposals-store";
import { createOrganization } from "./organizations-and-rls-store";

let db: KanonDb;
let close: () => Promise<void>;
const thesisId = "thesis-nvda";
const input = SubmitVersionedProposalArgsSchema.parse({
  ticker: "NVDA",
  baseSnapshotHash: "0".repeat(64),
  idempotencyKey: "key-one",
  proposal: {
    title: "Change valuation",
    kind: "valuation_update",
    rationale: "New earnings",
    changes: { basePe: 12, bullPe: 20 },
  },
});

beforeAll(async () => {
  ({ db, close } = await createMemoryKanonDb({ enforceRls: true }));
});
afterAll(() => close());

it("stores pending proposals exactly once and rejects stale snapshots", async () => {
  await withTenantContext(db, owner, async (tx) => {
    const live = () => buildServerThesisSnapshot(tx, thesisId);
    const before = await live();
    if (!before) throw new Error("missing seed thesis");
    const args = { ...input, userId: owner, thesisId, baseSnapshotHash: before.snapshotHash };
    const approvals = () =>
      tx.select().from(icApprovalsTable).where(eq(icApprovalsTable.thesisId, thesisId));
    const priorApprovals = await approvals();
    const created = await submitVersionedMcpProposal(tx, args);
    if (created.kind !== "created") throw new Error(created.kind);
    expect(created.proposal.status).toBe("pending");
    expect(await live()).toEqual(before);
    expect(await approvals()).toEqual(priorApprovals);
    expect(
      await submitVersionedMcpProposal(tx, {
        ...args,
        proposal: { ...args.proposal, changes: { bullPe: 20, basePe: 12 } },
      }),
    ).toMatchObject({
      kind: "deduplicated",
      proposal: { id: created.proposal.id },
    });
    expect(
      await submitVersionedMcpProposal(tx, {
        ...args,
        proposal: { ...args.proposal, changes: { basePe: 99, bullPe: 20 } },
      }),
    ).toEqual({ kind: "idempotency_conflict", proposalId: created.proposal.id });
    expect(
      await submitVersionedMcpProposal(tx, { ...args, baseSnapshotHash: input.baseSnapshotHash }),
    ).toEqual({ kind: "idempotency_conflict", proposalId: created.proposal.id });
    await tx
      .update(valuationScenariosTable)
      .set({ basePe: 101 })
      .where(eq(valuationScenariosTable.thesisId, thesisId));
    expect(await submitVersionedMcpProposal(tx, { ...args, idempotencyKey: "key-two" })).toEqual({
      kind: "stale_snapshot",
      currentSnapshotHash: (await live())?.snapshotHash,
    });
    expect(await tx.select().from(mcpProposalsTable)).toHaveLength(1);
  });
});

it("fails closed without tenant context and denies both outsider and viewer writes", async () => {
  await withSystemContext(db, "migration_seed", async (tx) => {
    const org = await createOrganization(tx, { name: "Research", createdBy: owner });
    await tx.update(thesesTable).set({ orgId: org.id }).where(eq(thesesTable.id, thesisId));
    await tx
      .insert(membershipsTable)
      .values({ orgId: org.id, userId: "viewer", role: "viewer", acceptedAt: new Date() });
  });
  expect(await db.select().from(mcpProposalsTable)).toEqual([]);
  for (const userId of ["outsider", "viewer"]) {
    await withTenantContext(db, userId, async (tx) => {
      const visible = await tx.select().from(thesesTable).where(eq(thesesTable.id, thesisId));
      expect(visible.length).toBe(userId === "viewer" ? 1 : 0);
      expect(await submitVersionedMcpProposal(tx, { ...input, userId, thesisId })).toEqual({
        kind: "forbidden",
      });
    });
  }
});

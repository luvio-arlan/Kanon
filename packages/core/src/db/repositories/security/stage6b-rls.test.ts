import { eq, sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createMemoryKanonDb, type KanonDb } from "../../client";
import {
  alertRulesTable,
  apiTokensTable,
  auditLogTable,
  inboxItemsTable,
  mcpProposalsTable,
  membershipsTable,
  orgInvitationsTable,
  restrictedListTable,
  sessionsTable,
  thesesTable,
  thesisPeersTable,
} from "../../schema";
import { createApiToken } from "../account/api-tokens-store";
import { createUserSession, getSessionUser, registerUser } from "../auth-store";
import {
  addRestrictedTicker,
  appendAuditLog,
  isTickerRestricted,
  listAuditLogs,
} from "../enterprise/audit-and-restricted-store";
import {
  acceptOrgInvitation,
  createOrganization,
  createOrgInvitation,
  listOrgMembers,
  removeOrgMember,
} from "../enterprise/organizations-and-rls-store";
import { createThesis } from "../thesis-mutations";
import { upsertThesisPeer } from "../warehouse/peers-and-estimates-store";
import { upsertAlertRule } from "../workflows/alert-evaluator-store";
import { createInboxItem } from "../workflows/inbox-and-forecasts-store";
import { withSystemContext, withTenantContext } from "./tenant-context";

describe("V2-1 Stage 6b RLS: all 7 auth/audit/org tables (40/40 coverage, G40)", () => {
  let db: KanonDb;
  let close: () => Promise<void>;

  beforeAll(async () => {
    const mem = await createMemoryKanonDb({ enforceRls: true });
    db = mem.db;
    close = mem.close;
  });

  afterAll(async () => {
    await close();
  });

  async function register(phone: string, displayName: string) {
    const res = await withSystemContext(db, "auth_bootstrap", (tx) =>
      registerUser(tx, {
        phone,
        password: "Password123!",
        confirmPassword: "Password123!",
        displayName,
        seedStarterWorkspace: false,
      }),
    );
    return res.user;
  }

  it("isolates credentials per tenant while pre-auth lookups keep working in auth_bootstrap", async () => {
    const a = await register("+8613800006001", "SixA");
    const b = await register("+8613800006002", "SixB");
    const { token: tokenA } = await withSystemContext(db, "auth_bootstrap", (tx) =>
      createUserSession(tx, a.id),
    );
    await withTenantContext(db, a.id, (tx) => createApiToken(tx, a.id, { name: "ci" }));

    const seenByB = await withTenantContext(db, b.id, async (tx) => ({
      sessions: await tx.select().from(sessionsTable),
      tokens: await tx.select().from(apiTokensTable),
      totp: await tx.execute(sql`SELECT * FROM user_totp_factors`),
    }));
    expect(seenByB.sessions.every((s) => s.userId === b.id)).toBe(true);
    expect(seenByB.tokens).toHaveLength(0);
    expect((Array.isArray(seenByB.totp) ? seenByB.totp : seenByB.totp.rows).length).toBe(0);
    expect(
      (await withTenantContext(db, a.id, (tx) => tx.select().from(apiTokensTable))).length,
    ).toBe(1);

    const resolved = await withSystemContext(db, "auth_bootstrap", (tx) =>
      getSessionUser(tx, tokenA),
    );
    expect(resolved?.id).toBe(a.id);
  });

  it("keeps one global audit hash chain across tenants and blocks impersonated inserts", async () => {
    const a = await register("+8613800006003", "AuditA");
    const b = await register("+8613800006004", "AuditB");
    await withTenantContext(db, a.id, (tx) =>
      appendAuditLog(tx, { actorUserId: a.id, action: "t.a", targetType: "x", targetId: "1" }),
    );
    await withTenantContext(db, b.id, (tx) =>
      appendAuditLog(tx, { actorUserId: b.id, action: "t.b", targetType: "x", targetId: "2" }),
    );
    const rows = await withSystemContext(db, "cron_tick", (tx) =>
      tx.select().from(auditLogTable).orderBy(auditLogTable.createdAt, auditLogTable.id),
    );
    const mine = rows.filter((r) => r.action === "t.a" || r.action === "t.b");
    expect(mine).toHaveLength(2);
    expect(mine[1]?.prevHash).toBe(mine[0]?.entryHash);

    const seenByB = await withTenantContext(db, b.id, (tx) => tx.select().from(auditLogTable));
    expect(seenByB.every((r) => r.actorUserId === b.id)).toBe(true);
    await expect(
      withTenantContext(db, b.id, (tx) =>
        appendAuditLog(tx, { actorUserId: a.id, action: "spoof", targetType: "x", targetId: "3" }),
      ),
    ).rejects.toThrow();
  });

  it("enforces memberships, org_invitations & restricted_list RLS with definer flows and fail-closed compliance", async () => {
    const owner = await register("+8613800006005", "OrgOwner");
    const analyst = await register("+8613800006006", "OrgAnalyst");
    const outsider = await register("+8613800006007", "OrgOutsider");

    await expect(
      createOrganization(db, { name: "NoCtxOrg", createdBy: owner.id }),
    ).rejects.toThrow();

    await expect(
      withTenantContext(db, outsider.id, (tx) =>
        createOrganization(tx, { name: "SpoofOrg", createdBy: owner.id }),
      ),
    ).rejects.toThrow();

    const org = await withTenantContext(db, owner.id, (tx) =>
      createOrganization(tx, { name: "Stage6b Capital", createdBy: owner.id }),
    );
    const inv = await withTenantContext(db, owner.id, (tx) =>
      createOrgInvitation(tx, {
        orgId: org.id,
        inviteeUserId: analyst.id,
        role: "analyst",
        invitedBy: owner.id,
      }),
    );

    const outsiderView = await withTenantContext(db, outsider.id, async (tx) => ({
      members: await tx.select().from(membershipsTable),
      invites: await tx.select().from(orgInvitationsTable),
      restricted: await tx.select().from(restrictedListTable),
    }));
    expect(outsiderView.members).toHaveLength(0);
    expect(outsiderView.invites).toHaveLength(0);
    expect(outsiderView.restricted).toHaveLength(0);
    await expect(
      withTenantContext(db, outsider.id, async (tx) => {
        await tx.insert(membershipsTable).values({
          orgId: org.id,
          userId: outsider.id,
          role: "owner",
          acceptedAt: new Date(),
        });
      }),
    ).rejects.toThrow();

    const tampered = await withTenantContext(db, analyst.id, (tx) =>
      tx
        .update(orgInvitationsTable)
        .set({ role: "owner" })
        .where(eq(orgInvitationsTable.id, inv.id))
        .returning(),
    );
    expect(tampered).toHaveLength(0);

    await expect(
      acceptOrgInvitation(db, { userId: analyst.id, invitationId: inv.id }),
    ).rejects.toThrow(/不属于当前登录账号/);

    const accepted = await withTenantContext(db, analyst.id, (tx) =>
      acceptOrgInvitation(tx, { userId: analyst.id, invitationId: inv.id }),
    );
    expect(accepted).toEqual({ orgId: org.id, role: "analyst" });
    const membersSeenByAnalyst = await withTenantContext(db, analyst.id, (tx) =>
      listOrgMembers(tx, org.id),
    );
    expect(membersSeenByAnalyst).toHaveLength(2);

    await expect(
      withTenantContext(db, analyst.id, (tx) =>
        addRestrictedTicker(tx, {
          orgId: org.id,
          ticker: "AAPL",
          reason: "Unauthorized",
          addedBy: analyst.id,
        }),
      ),
    ).rejects.toThrow();
    await withTenantContext(db, owner.id, (tx) =>
      addRestrictedTicker(tx, {
        orgId: org.id,
        ticker: "NVDA",
        reason: "MNPI blackout",
        addedBy: owner.id,
      }),
    );
    await withTenantContext(db, owner.id, (tx) =>
      removeOrgMember(tx, { orgId: org.id, userId: analyst.id, actorUserId: owner.id }),
    );
    const formerMemberRows = await withTenantContext(db, analyst.id, (tx) =>
      tx.select().from(restrictedListTable),
    );
    expect(formerMemberRows).toHaveLength(0);
    const stillBlocked = await withTenantContext(db, analyst.id, (tx) =>
      isTickerRestricted(tx, org.id, "NVDA"),
    );
    expect(stillBlocked).toBe(true);
  });

  it("0054: allows pm/compliance org audit_log reads, blocks pm invitation writes, and cascades thesis deletion under forced RLS", async () => {
    const owner = await register("+8613800006011", "M54Owner");
    const pm = await register("+8613800006012", "M54Pm");
    const compliance = await register("+8613800006013", "M54Comp");
    const analyst = await register("+8613800006014", "M54Analyst");

    const org = await withTenantContext(db, owner.id, (tx) =>
      createOrganization(tx, { name: "Migration54 Org", createdBy: owner.id }),
    );
    for (const [member, role] of [
      [pm, "pm"],
      [compliance, "compliance"],
      [analyst, "analyst"],
    ] as const) {
      const inv = await withTenantContext(db, owner.id, (tx) =>
        createOrgInvitation(tx, {
          orgId: org.id,
          inviteeUserId: member.id,
          role,
          invitedBy: owner.id,
        }),
      );
      await withTenantContext(db, member.id, (tx) =>
        acceptOrgInvitation(tx, { userId: member.id, invitationId: inv.id }),
      );
    }

    await withTenantContext(db, owner.id, (tx) =>
      appendAuditLog(tx, {
        actorUserId: owner.id,
        orgId: org.id,
        action: "ic.approved",
        targetType: "thesis",
        targetId: "t-audit-54",
      }),
    );

    const pmLogs = await withTenantContext(db, pm.id, (tx) => listAuditLogs(tx, pm.id));
    const compLogs = await withTenantContext(db, compliance.id, (tx) =>
      listAuditLogs(tx, compliance.id),
    );
    const analystLogs = await withTenantContext(db, analyst.id, (tx) =>
      tx.select().from(auditLogTable),
    );
    expect(pmLogs.some((l) => l.targetId === "t-audit-54")).toBe(true);
    expect(compLogs.some((l) => l.targetId === "t-audit-54")).toBe(true);
    expect(analystLogs.some((l) => l.targetId === "t-audit-54")).toBe(false);

    await expect(
      withTenantContext(db, pm.id, (tx) =>
        createOrgInvitation(tx, {
          orgId: org.id,
          inviteeUserId: analyst.id,
          role: "viewer",
          invitedBy: pm.id,
        }),
      ),
    ).rejects.toThrow();

    const thesis = await withTenantContext(db, owner.id, (tx) =>
      createThesis(
        tx,
        {
          ticker: "CASC54",
          companyName: "Cascade Test Corp",
          sectorTag: "半导体",
          currentPrice: 100,
          convictionSummary: "Cascade FK test",
        },
        owner.id,
      ),
    );
    const inboxId = await withTenantContext(db, owner.id, async (tx) => {
      await upsertThesisPeer(tx, { thesisId: thesis.id, ticker: "AMD", role: "peer" });
      await tx.insert(mcpProposalsTable).values({
        id: "mcp-casc-54",
        thesisId: thesis.id,
        userId: owner.id,
        ticker: thesis.ticker,
        baseSnapshotHash: "h1",
        idempotencyKey: "k-casc-54",
        proposalJson: {},
      });
      await upsertAlertRule(tx, {
        userId: owner.id,
        thesisId: thesis.id,
        kind: "price_hurdle",
        configJson: { targetPrice: 90 },
      });
      return createInboxItem(tx, {
        userId: owner.id,
        thesisId: thesis.id,
        kind: "price_hurdle",
        title: "Cascade inbox check",
        body: "Should preserve alert with null thesisId",
      });
    });

    await withTenantContext(db, owner.id, async (tx) => {
      await tx.delete(thesesTable).where(eq(thesesTable.id, thesis.id));
    });

    const after = await withTenantContext(db, owner.id, async (tx) => ({
      peers: await tx
        .select()
        .from(thesisPeersTable)
        .where(eq(thesisPeersTable.thesisId, thesis.id)),
      proposals: await tx
        .select()
        .from(mcpProposalsTable)
        .where(eq(mcpProposalsTable.thesisId, thesis.id)),
      rules: await tx.select().from(alertRulesTable).where(eq(alertRulesTable.thesisId, thesis.id)),
      inbox: await tx.select().from(inboxItemsTable).where(eq(inboxItemsTable.id, inboxId)),
    }));
    expect(after.peers).toHaveLength(0);
    expect(after.proposals).toHaveLength(0);
    expect(after.rules).toHaveLength(0);
    expect(after.inbox).toHaveLength(1);
    expect(after.inbox[0]?.thesisId).toBeNull();
  });
});

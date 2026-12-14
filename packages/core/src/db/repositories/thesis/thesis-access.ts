import { and, eq, inArray, isNotNull, or } from "drizzle-orm";
import type { KanonDb } from "../../client";
import { membershipsTable, type OrgRole, thesesTable } from "../../schema";
import { getOrgMemberRole, hasOrgCapability } from "../enterprise/organizations-and-rls-store";
import { detectRestatementsBatch } from "../warehouse/facts-pit-store";
import { getSecurityByTicker } from "../warehouse/securities-and-fx-store";

export type ThesisCapability = "read" | "write" | "delete" | "decide" | "comment";
export type ThesisAccessMode = ThesisCapability;

export interface ThesisAccess {
  thesisId: string;
  userId: string;
  ownerUserId: string;
  orgId: string | null;
  role: "owner" | OrgRole;
  canRead: boolean;
  canWrite: boolean;
  canDelete: boolean;
  canDecide: boolean;
  canComment: boolean;
}

export interface BootstrapRestatementMarker {
  concept: string;
  periodEnd: string;
  originalValue: number;
  restatedValue: number;
  restatedAccession: string;
  kind?: "restatement" | "split_recast";
}

const RESTATEMENT_CONCEPTS = ["revenue", "net_income", "diluted_eps"] as const;

function thesisAccessWhere(db: KanonDb, userId: string, roles: OrgRole[]) {
  const organizations = db
    .select({ orgId: membershipsTable.orgId })
    .from(membershipsTable)
    .where(
      and(
        eq(membershipsTable.userId, userId),
        isNotNull(membershipsTable.acceptedAt),
        inArray(membershipsTable.role, roles),
      ),
    );
  return or(eq(thesesTable.userId, userId), inArray(thesesTable.orgId, organizations));
}

export function buildThesisReadAccessWhere(db: KanonDb, userId: string) {
  return thesisAccessWhere(db, userId, ["owner", "pm", "analyst", "viewer", "compliance"]);
}

export function buildThesisWriteAccessWhere(db: KanonDb, userId: string) {
  return thesisAccessWhere(db, userId, ["owner", "pm", "analyst"]);
}

export function buildThesisDeleteAccessWhere(db: KanonDb, userId: string) {
  return thesisAccessWhere(db, userId, ["owner"]);
}

export function hasThesisCapability(access: ThesisAccess, need: ThesisCapability): boolean {
  if (need === "read") return access.canRead;
  if (need === "write") return access.canWrite;
  if (need === "delete") return access.canDelete;
  if (need === "decide") return access.canDecide;
  return access.canComment;
}

export async function resolveThesisAccessFromRow(
  db: KanonDb,
  row: { id: string; userId: string; orgId: string | null },
  userId: string,
): Promise<ThesisAccess | null> {
  const orgId = row.orgId ?? null;
  if (row.userId === userId) {
    const orgRole = orgId ? await getOrgMemberRole(db, orgId, userId) : null;
    return {
      thesisId: row.id,
      userId,
      ownerUserId: row.userId,
      orgId,
      role: orgRole ?? "owner",
      canRead: true,
      canWrite: true,
      canDelete: true,
      canDecide: orgId ? hasOrgCapability(orgRole, "ic.decide") : true,
      canComment: true,
    };
  }
  if (!orgId) return null;
  const role = await getOrgMemberRole(db, orgId, userId);
  if (!role || !hasOrgCapability(role, "org.read")) return null;
  return {
    thesisId: row.id,
    userId,
    ownerUserId: row.userId,
    orgId,
    role,
    canRead: true,
    canWrite: hasOrgCapability(role, "thesis.edit"),
    canDelete: role === "owner",
    canDecide: hasOrgCapability(role, "ic.decide"),
    canComment: true,
  };
}

export async function getThesisAccess(
  db: KanonDb,
  id: string,
  userId: string,
): Promise<ThesisAccess | null> {
  const [row] = await db
    .select({ id: thesesTable.id, userId: thesesTable.userId, orgId: thesesTable.orgId })
    .from(thesesTable)
    .where(eq(thesesTable.id, id))
    .limit(1);
  return row ? resolveThesisAccessFromRow(db, row, userId) : null;
}

export async function assertThesisAccess(
  db: KanonDb,
  id: string,
  userId: string,
  mode: ThesisCapability = "read",
): Promise<boolean> {
  const access = await getThesisAccess(db, id, userId);
  return access ? hasThesisCapability(access, mode) : false;
}

export async function getThesisIdentity(
  db: KanonDb,
  id: string,
  userId: string,
): Promise<{ ticker: string; companyName: string } | null> {
  const access = buildThesisReadAccessWhere(db, userId);
  const [row] = await db
    .select({ ticker: thesesTable.ticker, companyName: thesesTable.companyName })
    .from(thesesTable)
    .where(and(eq(thesesTable.id, id), access))
    .limit(1);
  return row ?? null;
}

export async function loadRestatementsForTicker(
  db: KanonDb,
  ticker: string,
): Promise<BootstrapRestatementMarker[]> {
  const sec = await getSecurityByTicker(db, ticker);
  if (!sec) return [];
  const rows = await detectRestatementsBatch(db, {
    securityId: sec.id,
    concepts: RESTATEMENT_CONCEPTS,
  });
  return rows
    .filter((r) => r.kind === "restatement")
    .map((r) => ({
      concept: r.concept,
      periodEnd: r.periodEnd,
      originalValue: r.originalValue,
      restatedValue: r.restatedValue,
      restatedAccession: r.restatedAccession,
      kind: r.kind,
    }));
}

import crypto from "node:crypto";
import { and, desc, eq, ne } from "drizzle-orm";
import type {
  IntakeAdoptTarget,
  IntakeCandidate,
  IntakeDocument,
  IntakeExtractedCandidate,
} from "../../../contracts/intel";
import { IntakePolicyError } from "../../../contracts/intel";
import { type KanonDb, runInTransaction } from "../../client";
import { intakeCandidatesTable, intakeDocumentsTable } from "../../schema";
import {
  adoptIntoGuidanceCommitment,
  adoptIntoManualFinancial,
  adoptIntoResearchNote,
  type IntakeCandRow,
  type IntakeDocRow,
} from "./intake-adopt-helpers";

export { IntakePolicyError };

function mapIntakeDocumentRow(row: IntakeDocRow): IntakeDocument {
  return { ...row, createdAt: row.createdAt.toISOString() };
}
function mapIntakeCandidateRow(row: IntakeCandRow): IntakeCandidate {
  const { createdAt: _c, updatedAt: _u, adoptedAt, ...rest } = row;
  return { ...rest, adoptedAt: adoptedAt?.toISOString() ?? null };
}

export async function listThesisIntake(
  db: KanonDb,
  thesisId: string,
  documentId?: string,
): Promise<{ documents: IntakeDocument[]; candidates: IntakeCandidate[] }> {
  const docs = await db
    .select()
    .from(intakeDocumentsTable)
    .where(eq(intakeDocumentsTable.thesisId, thesisId))
    .orderBy(desc(intakeDocumentsTable.createdAt))
    .limit(100);
  const load = (id?: string) =>
    db
      .select()
      .from(intakeCandidatesTable)
      .where(
        and(
          eq(intakeCandidatesTable.thesisId, thesisId),
          id === undefined ? undefined : eq(intakeCandidatesTable.documentId, id),
        ),
      )
      .orderBy(desc(intakeCandidatesTable.createdAt))
      .limit(400);
  const cands = await load(documentId);
  if (documentId === undefined && docs[0] && cands.length === 400) {
    const latest = await load(docs[0].id);
    const ids = new Set(latest.map((c) => c.id));
    cands.splice(
      0,
      cands.length,
      ...[...latest, ...cands.filter((c) => !ids.has(c.id))].slice(0, 400),
    );
  }
  return {
    documents: docs.map(mapIntakeDocumentRow),
    candidates: cands.map(mapIntakeCandidateRow),
  };
}

export async function saveIntakeExtraction(
  db: KanonDb,
  params: Omit<IntakeDocument, "id" | "createdAt"> & {
    candidates: readonly IntakeExtractedCandidate[];
  },
): Promise<{ document: IntakeDocument; candidates: IntakeCandidate[] }> {
  return runInTransaction(db, async (tx) => {
    const docId = `indoc_${crypto.randomUUID()}`;
    const now = new Date();
    const [insertedDoc] = await tx
      .insert(intakeDocumentsTable)
      .values({
        id: docId,
        thesisId: params.thesisId,
        title: params.title,
        sourceKind: params.sourceKind,
        docVersion: params.docVersion,
        authorized: params.authorized,
        llmOutboundAllowed: params.llmOutboundAllowed,
        pageCount: Math.max(1, Math.trunc(params.pageCount)),
        excerpt: params.excerpt.slice(0, 2000),
        createdAt: now,
      })
      .returning();
    if (!insertedDoc) throw new IntakePolicyError("INSERT_FAILED", "文档入库记录写入失败。", 500);
    if (params.candidates.length === 0) {
      return { document: mapIntakeDocumentRow(insertedDoc), candidates: [] };
    }
    const rows = params.candidates.map((cand) => ({
      ...cand,
      id: `incand_${crypto.randomUUID()}`,
      documentId: docId,
      thesisId: params.thesisId,
      createdAt: now,
      updatedAt: now,
    }));
    const insertedCands: IntakeCandRow[] = [];
    for (let i = 0; i < rows.length; i += 500) {
      const batch = await tx
        .insert(intakeCandidatesTable)
        .values(rows.slice(i, i + 500))
        .returning();
      insertedCands.push(...batch);
    }
    return {
      document: mapIntakeDocumentRow(insertedDoc),
      candidates: insertedCands.map(mapIntakeCandidateRow),
    };
  });
}

function assertAdoptableCandidate(cand: IntakeCandRow | undefined): asserts cand is IntakeCandRow {
  if (!cand) throw new IntakePolicyError("NOT_FOUND", "候选条目不存在。", 404);
  if (cand.status === "ambiguous") {
    throw new IntakePolicyError(
      "AMBIGUOUS_CANDIDATE",
      "存在口径或单位歧义的候选不可直接采纳，请先人工核对。",
      422,
    );
  }
  if (cand.status === "adopted") {
    throw new IntakePolicyError("ALREADY_ADOPTED", "该候选条目已采纳。", 409);
  }
  if (cand.status === "rejected") {
    throw new IntakePolicyError("ALREADY_REJECTED", "该候选条目已忽略。", 409);
  }
}

interface AdoptParams {
  thesisId: string;
  userId: string;
  ticker: string;
  companyName: string;
  securityId?: string | null;
  target: IntakeAdoptTarget;
  candidateId: string;
}
async function writeAdoptedTarget(
  tx: KanonDb,
  params: AdoptParams & { doc: IntakeDocRow; cand: IntakeCandRow },
): Promise<string> {
  if (params.target === "research_note") return adoptIntoResearchNote(tx, params);
  if (params.target === "guidance_commitment") return adoptIntoGuidanceCommitment(tx, params);
  return adoptIntoManualFinancial(tx, params);
}

export async function adoptIntakeCandidate(
  db: KanonDb,
  params: AdoptParams,
): Promise<{ adoptedRefId: string }> {
  return runInTransaction(db, async (tx) => {
    const byId = eq(intakeCandidatesTable.id, params.candidateId);
    const now = new Date();
    const [cand] = await tx
      .update(intakeCandidatesTable)
      .set({ status: "adopted", adoptedTarget: params.target, adoptedAt: now, updatedAt: now })
      .where(
        and(
          byId,
          eq(intakeCandidatesTable.thesisId, params.thesisId),
          eq(intakeCandidatesTable.status, "ready"),
        ),
      )
      .returning();
    if (!cand) {
      const [existing] = await tx
        .select()
        .from(intakeCandidatesTable)
        .where(and(byId, eq(intakeCandidatesTable.thesisId, params.thesisId)))
        .limit(1);
      assertAdoptableCandidate(existing);
      throw new IntakePolicyError("CONFLICT", "候选状态已更改。", 409);
    }
    const [doc] = await tx
      .select()
      .from(intakeDocumentsTable)
      .where(
        and(
          eq(intakeDocumentsTable.id, cand.documentId),
          eq(intakeDocumentsTable.thesisId, params.thesisId),
        ),
      )
      .limit(1);
    if (!doc) throw new IntakePolicyError("NOT_FOUND", "候选所属文档不存在。", 404);
    const adoptedRefId = await writeAdoptedTarget(tx, { ...params, doc, cand });
    await tx
      .update(intakeCandidatesTable)
      .set({ adoptedRefId })
      .where(and(byId, eq(intakeCandidatesTable.thesisId, params.thesisId)));
    return { adoptedRefId };
  });
}

export async function rejectIntakeCandidate(
  db: KanonDb,
  params: { thesisId: string; candidateId: string; reason?: string },
): Promise<boolean> {
  const byId = eq(intakeCandidatesTable.id, params.candidateId);
  const updated = await db
    .update(intakeCandidatesTable)
    .set({
      status: "rejected",
      reason: params.reason?.trim().slice(0, 240) || undefined,
      updatedAt: new Date(),
    })
    .where(
      and(
        byId,
        eq(intakeCandidatesTable.thesisId, params.thesisId),
        ne(intakeCandidatesTable.status, "adopted"),
      ),
    )
    .returning();
  if (updated.length) return true;
  const [cand] = await db
    .select()
    .from(intakeCandidatesTable)
    .where(and(byId, eq(intakeCandidatesTable.thesisId, params.thesisId)))
    .limit(1);
  if (!cand) throw new IntakePolicyError("NOT_FOUND", "候选条目不存在。", 404);
  throw new IntakePolicyError("ALREADY_ADOPTED", "已采纳的候选条目不可忽略。", 409);
}

import {
  diffThesisRevisions,
  IsoDateSchema,
  reportRevisionScenarios,
  SubmitVersionedProposalArgsSchema,
} from "@kanon/core";
import {
  getFactsAsOf,
  getSecurityByTicker,
  getThesisByTicker,
  getThesisRevisionAsOf,
  getThesisRevisionsByIds,
  type KanonDb,
  submitVersionedMcpProposal,
} from "@kanon/core/db";
import { z } from "zod";

const ticker = SubmitVersionedProposalArgsSchema.shape.ticker;
const id = z.string().trim().min(1);
export const AsOfArgs = z.object({
  ticker,
  asOfDate: IsoDateSchema.pipe(z.iso.date()),
  concepts: z
    .array(id)
    .max(15)
    .default([
      "revenue",
      "net_income",
      "operating_income",
      "free_cash_flow",
      "diluted_eps",
      "cash_and_equiv",
      "total_debt",
    ]),
});
export const DiffArgs = z.object({ ticker, fromRevisionId: id, toRevisionId: id });

function failure(error: string, code?: string) {
  return { isError: true, payload: { error, code } };
}

export async function handleReadDossierAsOf(db: KanonDb, userId: string, args: unknown) {
  const parsed = AsOfArgs.safeParse(args);
  if (!parsed.success) return failure(parsed.error.message);
  const { ticker, asOfDate, concepts } = parsed.data;
  const match = await getThesisByTicker(db, ticker, userId);
  if (!match) return failure("未找到该研究档案。");
  const [revisionAsOf, sec] = await Promise.all([
    getThesisRevisionAsOf(db, match.id, asOfDate),
    getSecurityByTicker(db, match.ticker),
  ]);
  const facts = sec
    ? await Promise.all(
        [...new Set(concepts)].map((concept) =>
          getFactsAsOf(db, { securityId: sec.id, concept, asOfDate }),
        ),
      )
    : [];
  return {
    payload: {
      ticker: match.ticker,
      thesisId: match.id,
      companyName: match.companyName,
      asOfDate,
      revisionAsOf: revisionAsOf && reportRevisionScenarios(revisionAsOf),
      noRevisionBeforeDate: revisionAsOf === null,
      pitFacts: facts.flat(),
    },
  };
}

export async function handleDiffThesisVersions(db: KanonDb, userId: string, args: unknown) {
  const parsed = DiffArgs.safeParse(args);
  if (!parsed.success) return failure(parsed.error.message);
  const { ticker, fromRevisionId, toRevisionId } = parsed.data;
  const match = await getThesisByTicker(db, ticker, userId);
  if (!match) return failure("未找到该研究档案。");
  const rows = await getThesisRevisionsByIds(db, match.id, [fromRevisionId, toRevisionId]);
  const from = rows.find((row) => row.id === fromRevisionId);
  const to = rows.find((row) => row.id === toRevisionId);
  if (!from || !to) return failure("未找到该研究档案的指定版本。", "REVISION_NOT_FOUND");
  return {
    payload: { ticker: match.ticker, thesisId: match.id, diff: diffThesisRevisions(from, to) },
  };
}

export async function handleSubmitVersionedProposal(db: KanonDb, userId: string, args: unknown) {
  const parsed = SubmitVersionedProposalArgsSchema.safeParse(args);
  if (!parsed.success) return failure(parsed.error.message);
  const match = await getThesisByTicker(db, parsed.data.ticker, userId);
  const forbidden = failure("无权向该研究档案提交提案。", "FORBIDDEN");
  if (!match) return forbidden;
  const out = await submitVersionedMcpProposal(db, {
    ...parsed.data,
    userId,
    thesisId: match.id,
    ticker: match.ticker,
  });
  if (out.kind === "stale_snapshot")
    return {
      isError: true,
      payload: {
        code: "STALE_SNAPSHOT",
        error: "STALE_SNAPSHOT: 档案快照已过期，请先重新读取最新快照。",
        currentSnapshotHash: out.currentSnapshotHash,
      },
    };
  if (out.kind === "idempotency_conflict")
    return {
      isError: true,
      payload: {
        code: "IDEMPOTENCY_CONFLICT",
        error: "同一幂等键已绑定其他提案。",
        proposalId: out.proposalId,
      },
    };
  if (out.kind === "forbidden" || out.kind === "not_found") return forbidden;
  const { id: proposalId, thesisId, ticker, status, baseSnapshotHash } = out.proposal;
  return {
    payload: {
      ok: true,
      deduplicated: out.kind === "deduplicated",
      proposalId,
      thesisId,
      ticker,
      status,
      baseSnapshotHash,
      mutatedLiveThesis: false,
      approvedIc: false,
    },
  };
}

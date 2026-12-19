import {
  type EarningsDigest,
  EarningsDigestSchema,
  getResearchStepMeta,
  type InvestmentMemo,
  InvestmentMemoSchema,
  type RedTeamReport,
  RedTeamReportSchema,
  type SavedCopilotOutput,
} from "@kanon/core";
import { loadThesisCanvasBootstrap } from "@kanon/core/db";
import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { cache } from "react";
import { getServerAuthContext } from "@/app/api/_lib/auth-session";
import { withUserDb } from "@/app/api/_lib/db-context";
import { ResearchCanvasShell } from "@/features/thesis";

export const dynamic = "force-dynamic";

const loadCachedCanvasBootstrap = cache((id: string, userId: string) =>
  withUserDb(userId, (tx) => loadThesisCanvasBootstrap(tx, id, userId)),
);

interface ThesisPageProps {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ step?: string }>;
}

function parseInitialStep(raw?: string): 1 | 2 | 3 | 4 | 5 {
  const n = Number(raw);
  if (n === 1 || n === 2 || n === 3 || n === 4 || n === 5) return n;
  return 1;
}

function parseRow<T>(
  rows: readonly SavedCopilotOutput[],
  action: SavedCopilotOutput["action"],
  schema: { safeParse: (input: unknown) => { success: true; data: T } | { success: false } },
): T | null {
  const match = rows.find((row) => row.action === action);
  if (!match) return null;
  const parsed = schema.safeParse(match.payload);
  return parsed.success ? parsed.data : null;
}

function hydrateCopilotOutputs(rows: readonly SavedCopilotOutput[]) {
  const redTeam = parseRow<RedTeamReport>(rows, "red_team", RedTeamReportSchema);
  return {
    redTeam,
    redTeamAt: redTeam ? (rows.find((r) => r.action === "red_team")?.updatedAt ?? null) : null,
    digest: parseRow<EarningsDigest>(rows, "earnings_digest", EarningsDigestSchema),
    investmentMemo: parseRow<InvestmentMemo>(rows, "investment_memo", InvestmentMemoSchema),
  };
}

export async function generateMetadata({
  params,
  searchParams,
}: ThesisPageProps): Promise<Metadata> {
  const [{ id }, auth] = await Promise.all([params, getServerAuthContext()]);
  if (!auth.user) return { title: "研究画布 — KANON 卡农" };
  const data = await loadCachedCanvasBootstrap(id, auth.user.id);
  if (!data) return { title: "研究画布 — KANON 卡农" };
  return {
    title: `${data.thesis.ticker} · ${data.thesis.companyName} · ${getResearchStepMeta(parseInitialStep((await searchParams).step)).title} — KANON 卡农`,
  };
}

export default async function ThesisCanvasPage({ params, searchParams }: ThesisPageProps) {
  const [{ id }, query] = await Promise.all([params, searchParams]);
  const auth = await getServerAuthContext();
  const initialStep = parseInitialStep(query.step);
  if (!auth.user) {
    const returnPath = initialStep > 1 ? `/thesis/${id}?step=${initialStep}` : `/thesis/${id}`;
    redirect(`/login?next=${encodeURIComponent(returnPath)}`);
  }
  const data = await loadCachedCanvasBootstrap(id, auth.user.id);
  if (!data) {
    notFound();
  }

  return (
    <ResearchCanvasShell
      key={data.thesis.id}
      currentUser={auth.user}
      initialThesis={data.thesis}
      access={data.access}
      initialStep={initialStep}
      allTheses={data.allTheses}
      glossary={data.glossary}
      initialSecSnapshot={data.secSnapshot}
      initialRestatements={data.restatements}
      initialCopilot={hydrateCopilotOutputs(data.savedOutputs)}
      initialRevisions={data.revisions}
      initialReviews={data.reviews}
      initialAgentRun={data.latestAgentRun}
      inboundCrossChecks={data.inboundCrossChecks}
      initialResearchNotes={data.researchNotes}
    />
  );
}

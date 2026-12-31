import { afterAll, beforeAll, expect, it } from "vitest";
import {
  INTAKE_LOCAL_ONLY_MARKER,
  type IntakeAdoptTarget,
  type IntakeExtractedCandidate,
} from "../../../contracts/intel";
import { analyzeSecForensics } from "../../../math/sec-forensics";
import { createMemoryKanonDb, type KanonDb } from "../../client";
import { filingsTable, fxRatesDailyTable, securitiesTable } from "../../schema";
import { registerUser } from "../auth-store";
import { listResearchNotes, updateResearchNote } from "../library/research-notes-store";
import { getSecSnapshotForUser, upsertUserSecOverride } from "../sec/user-sec-overrides-store";
import { withSystemContext, withTenantContext } from "../security/tenant-context";
import { createThesis } from "../thesis-mutations";
import { listGuidanceCommitments } from "./guidance-store";
import {
  adoptIntakeCandidate,
  listThesisIntake,
  rejectIntakeCandidate,
  saveIntakeExtraction,
} from "./intake-store";
import { getLatestFilingRedline, upsertFilingRedline } from "./redline-store";

let db: KanonDb, close: () => Promise<void>, userId: string, other: string, thesisId: string;
const companyName = "Fixture";
const base: IntakeExtractedCandidate = {
  docVersion: "v1",
  page: 2,
  tableOrRow: "Revenue",
  quote: "Revenue per annual filing",
  metric: "revenue",
  value: 100,
  unit: "currency",
  currency: "USD",
  period: "FY2025",
  basis: "ifrs",
  status: "ready",
  reason: null,
};
const tenant = <T>(work: (tx: KanonDb) => Promise<T>) => withTenantContext(db, userId, work);
async function user(phone: string) {
  return withSystemContext(
    db,
    "auth_bootstrap",
    async (tx) =>
      (
        await registerUser(tx, {
          phone,
          password: "Password123!",
          confirmPassword: "Password123!",
          displayName: companyName,
          seedStarterWorkspace: false,
        })
      ).user.id,
  );
}
beforeAll(async () => {
  ({ db, close } = await createMemoryKanonDb({ enforceRls: true }));
  userId = await user("+8613800008101");
  other = await user("+8613800008102");
  thesisId = (
    await tenant((tx) =>
      createThesis(
        tx,
        { ticker: "TEST", companyName, sectorTag: "Tech", currentPrice: 10 },
        userId,
      ),
    )
  ).id;
});
afterAll(() => close());
async function save(...rows: Partial<IntakeExtractedCandidate>[]) {
  return tenant((tx) =>
    saveIntakeExtraction(tx, {
      thesisId,
      title: companyName,
      sourceKind: "hkex_pdf",
      docVersion: "v1",
      authorized: false,
      llmOutboundAllowed: false,
      pageCount: 2,
      excerpt: "source",
      candidates: rows.map((r) => ({ ...base, ...r })),
    }),
  );
}
async function candidate(row: Partial<IntakeExtractedCandidate> = {}) {
  const [cand] = (await save(row)).candidates;
  if (!cand) throw new Error("missing fixture");
  return cand.id;
}
function adopt(candidateId: string, target: IntakeAdoptTarget, ticker = "TEST") {
  return tenant((tx) =>
    adoptIntakeCandidate(tx, { thesisId, userId, ticker, companyName, candidateId, target }),
  );
}
function reject(candidateId: string) {
  return tenant((tx) => rejectIntakeCandidate(tx, { candidateId, thesisId }));
}
const snapshot = (ticker: string) => tenant((tx) => getSecSnapshotForUser(tx, ticker, userId));

it("isolates documents, candidates and adoption across tenants; extraction alone creates no target", async () => {
  const saved = await save({});
  const id = saved.candidates[0]?.id ?? "";
  expect(await snapshot("TEST")).toBeNull();
  expect(await tenant((tx) => listResearchNotes(tx, thesisId))).toEqual([]);
  expect(await tenant((tx) => listGuidanceCommitments(tx, thesisId))).toEqual([]);
  await withTenantContext(db, other, async (tx) => {
    expect(await listThesisIntake(tx, thesisId)).toEqual({ documents: [], candidates: [] });
    await expect(
      adoptIntakeCandidate(tx, {
        userId: other,
        thesisId,
        ticker: "TEST",
        companyName,
        candidateId: id,
        target: "research_note",
      }),
    ).rejects.toMatchObject({ code: "NOT_FOUND", status: 404 });
    await expect(rejectIntakeCandidate(tx, { thesisId, candidateId: id })).rejects.toMatchObject({
      status: 404,
    });
  });
  const latest = await save({ status: "ambiguous", value: null });
  const ambiguous = latest.candidates[0]?.id ?? "";
  expect(
    (await tenant((tx) => listThesisIntake(tx, thesisId, saved.document.id))).candidates.map(
      (c) => c.id,
    ),
  ).toEqual([id]);
  await expect(adopt(ambiguous, "research_note")).rejects.toMatchObject({
    status: 422,
    code: "AMBIGUOUS_CANDIDATE",
  });
  expect(await reject(ambiguous)).toBe(true);
  await expect(adopt(ambiguous, "research_note")).rejects.toMatchObject({
    status: 409,
    code: "ALREADY_REJECTED",
  });
});

it("claims exactly once and tags local-only content", async () => {
  const id = await candidate();
  const results = await Promise.allSettled([
    adopt(id, "research_note"),
    adopt(id, "research_note"),
  ]);
  expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
  expect(results.find((r) => r.status === "rejected")).toMatchObject({
    reason: { code: "ALREADY_ADOPTED", status: 409 },
  });
  await expect(reject(id)).rejects.toMatchObject({ status: 409, code: "ALREADY_ADOPTED" });
  const notes = await tenant((tx) => listResearchNotes(tx, thesisId));
  expect(notes).toHaveLength(1);
  expect(notes[0]?.content.startsWith(`${INTAKE_LOCAL_ONLY_MARKER}\n`)).toBe(true);
  const edited = await tenant((tx) =>
    updateResearchNote(tx, {
      thesisId,
      userId,
      input: { noteId: notes[0]?.id ?? "", content: "Only this workspace can read this note." },
    }),
  );
  expect(edited?.content).toBe(
    `${INTAKE_LOCAL_ONLY_MARKER}\nOnly this workspace can read this note.`,
  );
});

it.each([
  [{ currency: "HKD" }, "manual_financial", "CURRENCY_CONVERSION_REQUIRED"],
  [{ period: "FY2025 Q1" }, "manual_financial", "INVALID_FINANCIAL_PERIOD"],
  [{ basis: "non_gaap" }, "manual_financial", "INVALID_FINANCIAL_BASIS"],
  [{ unit: "pct" }, "manual_financial", "INVALID_FINANCIAL_UNIT"],
  [{ currency: "CNY" }, "guidance_commitment", "CURRENCY_MISMATCH"],
  [{ value: null }, "guidance_commitment", "INVALID_GUIDANCE_CANDIDATE"],
  [{ period: "2H2025" }, "guidance_commitment", "UNSUPPORTED_GUIDANCE_PERIOD"],
] as const)("rolls back an invalid adoption: %j %s %s", async (row, target, code) => {
  const id = await candidate(row);
  await expect(adopt(id, target)).rejects.toMatchObject({ code, status: 422 });
  expect(
    (await tenant((tx) => listThesisIntake(tx, thesisId))).candidates.find((c) => c.id === id)
      ?.status,
  ).toBe("ready");
});

it("accepts non-USD percentage guidance with manual page provenance", async () => {
  const saved = await save({
    metric: "gross_margin",
    unit: "pct",
    currency: "CNY",
    period: "1Q2025",
  });
  await adopt(saved.candidates[0]?.id ?? "", "guidance_commitment");
  const [draft] = await tenant((tx) => listGuidanceCommitments(tx, thesisId));
  expect(draft).toMatchObject({
    status: "draft_legacy",
    low: 100,
    targetFiscalPeriod: "Q1",
    sourceKind: "manual",
    sourceUrl: `https://app.kanon.hk/intake/${saved.document.id}#p2`,
    quote: expect.stringContaining(INTAKE_LOCAL_ONLY_MARKER),
  });
});

it("converts verified currency, retains native values, and derives facts from the latest year", async () => {
  const id = await candidate({ currency: "CNY" });
  await expect(adopt(id, "manual_financial", "FX")).rejects.toMatchObject({
    code: "CURRENCY_CONVERSION_REQUIRED",
    status: 422,
  });
  await withSystemContext(db, "auth_bootstrap", async (tx) => {
    await tx
      .insert(fxRatesDailyTable)
      .values({ currency: "CNY", rateDate: "2025-12-31", usdPerUnit: 0.14 });
  });
  await adopt(id, "manual_financial", "FX");
  await adopt(
    await candidate({ metric: "gross_margin", unit: "pct", currency: "PCT", value: 20 }),
    "manual_financial",
    "FX",
  );
  await adopt(await candidate({ currency: "CNY", period: "FY2024" }), "manual_financial", "FX");
  await adopt(
    await candidate({ metric: "net_income", currency: "CNY", value: 50 }),
    "manual_financial",
    "FX",
  );
  const snap = await snapshot("FX");
  expect(snap?.reportingCurrency).toBe("CNY");
  expect(snap?.annuals.map((r) => r.fiscalYear)).toEqual(["FY2024", "FY2025"]);
  const latest = snap?.annuals.at(-1);
  expect(latest?.localOnly).toBe(true);
  if (!snap) throw new Error("snapshot");
  const rewritten = await tenant((tx) =>
    upsertUserSecOverride(tx, userId, {
      ...snap,
      annuals: snap.annuals.map(({ localOnly: _, ...data }) => data),
    }),
  );
  expect(rewritten.annuals.at(-1)?.localOnly).toBe(true);
  expect(latest?.revenue).toBeCloseTo(14);
  expect(latest?.grossProfit).toBeCloseTo(2.8);
  expect(latest).toMatchObject({
    grossMarginPct: 20,
    nativeValues: { revenue: 100, netIncome: 50 },
  });
  expect(analyzeSecForensics(snap?.annuals ?? [])?.latestFiscalYear).toBe("FY2025");
  expect(snap?.facts[0]).toMatchObject({
    period: "FY2025",
    valueFormatted: expect.stringContaining("USD 14"),
  });
  await expect(adopt(await candidate(), "manual_financial", "FX")).rejects.toMatchObject({
    code: "CURRENCY_MISMATCH",
  });
  await adopt(
    await candidate({ metric: "gross_margin", unit: "pct", currency: "PCT" }),
    "manual_financial",
    "PCT",
  );
  expect((await snapshot("PCT"))?.reportingCurrency).toBe("USD");
});

it("uses the snapshot FX and ADR ratio for EPS while retaining native EPS", async () => {
  await tenant((tx) =>
    upsertUserSecOverride(tx, userId, {
      ticker: "ADR",
      entityName: "ADR fixture",
      cik: "999",
      source: "manual-verified",
      fetchedAt: new Date().toISOString(),
      reportingCurrency: "HKD",
      fxToUsd: 0.127,
      adrRatio: 4,
      annuals: [],
      quarterlies: [],
      facts: [],
      filings: [],
    }),
  );
  await adopt(
    await candidate({ metric: "diluted_eps", unit: "per_share", currency: " hkd ", value: 3.25 }),
    "manual_financial",
    "ADR",
  );
  expect((await snapshot("ADR"))?.annuals[0]).toMatchObject({
    dilutedEps: 1.65,
    nativeValues: { dilutedEps: 3.25 },
  });
});

it("selects the latest filed redline/2 even after older filings are recomputed", async () => {
  await withSystemContext(db, "auth_bootstrap", async (tx) => {
    const securityId = "redline-fixture";
    await tx.insert(securitiesTable).values({ id: securityId, ticker: "RDL", name: companyName });
    for (const year of [2022, 2023, 2024, 2025])
      await tx.insert(filingsTable).values({
        securityId,
        cik: "1",
        accession: `r${year}`,
        fiscalYear: year,
        fiscalPeriod: "FY",
        filedAt: `${year}-04-01`,
        form: "10-K",
        primaryDocUrl: "https://example.com",
      });
    for (const [year, algoVersion] of [
      [2024, "redline/2"],
      [2023, "redline/2"],
      [2025, "redline/1"],
    ] as const)
      await upsertFilingRedline(tx, {
        currentAccession: `r${year}`,
        previousAccession: `r${year - 1}`,
        sectionCode: "mda",
        status: "ready",
        algoVersion,
        stats: null,
        changes: [],
      });
    expect(await getLatestFilingRedline(tx, securityId)).toMatchObject({
      currentAccession: "r2024",
      current: {
        accession: "r2024",
        filedAt: "2024-04-01",
        form: "10-K",
        documentUrl: "https://example.com",
      },
      previous: { accession: "r2023", filedAt: "2023-04-01" },
      algoVersion: "redline/2",
    });
    expect(
      await getLatestFilingRedline(tx, securityId, { sectionCode: "risk_factors" }),
    ).toBeNull();
    expect(
      await getLatestFilingRedline(tx, securityId, { sectionCode: "mda", forms: ["10-Q"] }),
    ).toBeNull();
    expect(
      await getLatestFilingRedline(tx, securityId, { sectionCode: "mda", fiscalYear: 2023 }),
    ).toMatchObject({ currentAccession: "r2023" });
  });
});

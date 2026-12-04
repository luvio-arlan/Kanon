import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  EARNINGS_DELTA_FORMULA_VERSION,
  EarningsDeltaOpenOrUpdateSchema,
  EarningsDeltaSignSchema,
} from "../../../contracts/earnings";
import { createMemoryKanonDb, type KanonDb } from "../../client";
import {
  auditLogTable,
  earningsDeltasTable,
  guidanceCommitmentsTable,
  hypothesesTable,
  hypothesisStatusEventsTable,
} from "../../schema";
import { registerUser } from "../auth-store";
import {
  acceptOrgInvitation,
  assignThesisToOrganization,
  createOrganization,
  createOrgInvitation,
} from "../enterprise/organizations-and-rls-store";
import { withSystemContext, withTenantContext } from "../security/tenant-context";
import { createThesis } from "../thesis-mutations";
import { getThesisById } from "../thesis-queries";
import { computeEarningsDeltaReplayHash, EarningsDeltaError } from "./earnings-delta/helpers";
import {
  listEarningsDeltas,
  openOrUpdateEarningsDelta,
  signEarningsDelta,
} from "./earnings-delta-store";
import { createImmutableForecast } from "./inbox-and-forecasts-store";

describe("Earnings Delta Change Order Store & Fail-Closed RLS", () => {
  let db: KanonDb;
  let close: () => Promise<void>;

  beforeAll(async () => {
    const mem = await createMemoryKanonDb();
    db = mem.db;
    close = mem.close;
  });

  afterAll(async () => {
    await close();
  });

  async function registerPlainUser(phone: string, displayName: string) {
    const res = await registerUser(db, {
      phone,
      displayName,
      password: "Password123!",
      confirmPassword: "Password123!",
      seedStarterWorkspace: false,
    });
    return res.user;
  }

  it("tracks multi-stage revisions (press_release -> filing_10q_10k -> restatement) under ONE event with frozen preSnapshot", async () => {
    const user = await registerPlainUser("13800010001", "StageTester");
    const thesis = await createThesis(
      db,
      { ticker: "EDST", companyName: "Delta Stage Corp", sectorTag: "Semis", currentPrice: 120 },
      user.id,
    );

    const open1 = await openOrUpdateEarningsDelta(db, {
      thesisId: thesis.id,
      userId: user.id,
      input: EarningsDeltaOpenOrUpdateSchema.parse({
        op: "open_or_update",
        fiscalYear: 2026,
        fiscalPeriod: "Q1",
        stage: "press_release",
        sourceLabel: "FY26 Q1 8-K Press Release",
        summary: "营收超预期 4%，毛利率承压 40bps。",
        comparisons: [
          {
            metric: "Revenue",
            unit: "USD B",
            basis: "gaap",
            actual: 12.4,
            teamForecast: 11.9,
            managementGuidance: "$11.8B - $12.2B",
            guidanceVerdict: "beat",
            note: "AI 网络需求拉动",
          },
        ],
        postDelta: {
          nextBaseTarget: 150,
          hypothesisUpdates: [],
          kpiLinks: ["Revenue"],
          guidanceVerdictIds: [],
        },
        idempotencyKey: "open-edst-q1-pr",
      }),
    });
    expect(open1.created).toBe(true);
    expect(open1.idempotentReplay).toBe(false);
    expect(open1.delta.preSnapshot.preForecastFrozen).toBe(false);
    expect(open1.delta.preSnapshot.frozenForecastIds).toEqual([]);
    expect(open1.delta.revisions).toHaveLength(1);
    const frozenSnapshot = open1.delta.preSnapshot;

    // Sign press_release stage first
    const signed1 = await signEarningsDelta(db, {
      thesisId: thesis.id,
      userId: user.id,
      input: EarningsDeltaSignSchema.parse({
        op: "sign",
        deltaId: open1.delta.id,
        verdict: "maintain",
        rationale: "快报符合核心主线，等待 10-Q 现金流附注确认后评估是否上修。",
        idempotencyKey: "sign-edst-q1-pr",
      }),
    });
    expect(signed1.delta.status).toBe("signed");
    expect(signed1.delta.verdict).toBe("maintain");
    expect(signed1.delta.replayHash).toMatch(/^[a-f0-9]{64}$/);

    // Same-stage revision after sign must reject with 409 ALREADY_SIGNED
    await expect(
      openOrUpdateEarningsDelta(db, {
        thesisId: thesis.id,
        userId: user.id,
        input: EarningsDeltaOpenOrUpdateSchema.parse({
          op: "open_or_update",
          fiscalYear: 2026,
          fiscalPeriod: "Q1",
          stage: "press_release",
          sourceLabel: "Duplicate PR Stage",
          summary: "不应允许同阶段修改",
          idempotencyKey: "open-edst-q1-pr-2",
        }),
      }),
    ).rejects.toMatchObject({ code: "ALREADY_SIGNED", status: 409 });

    // Higher stage: filing_10q_10k reopens the SAME event and preserves preSnapshot verbatim
    const open2 = await openOrUpdateEarningsDelta(db, {
      thesisId: thesis.id,
      userId: user.id,
      input: EarningsDeltaOpenOrUpdateSchema.parse({
        op: "open_or_update",
        fiscalYear: 2026,
        fiscalPeriod: "Q1",
        stage: "filing_10q_10k",
        sourceLabel: "FY26 Q1 Form 10-Q",
        accession: "0001045810-26-000101",
        summary: "10-Q 核验经营现金流转化率 108%，存货周转健康。",
        idempotencyKey: "open-edst-q1-10q",
      }),
    });
    expect(open2.created).toBe(false);
    expect(open2.idempotentReplay).toBe(false);
    expect(open2.delta.id).toBe(open1.delta.id);
    expect(open2.delta.status).toBe("open");
    expect(open2.delta.latestStage).toBe("filing_10q_10k");
    expect(open2.delta.revisions).toHaveLength(2);
    expect(open2.delta.preSnapshot).toEqual(frozenSnapshot);
    expect(open2.delta.verdict).toBeNull();
    expect(open2.delta.replayHash).toBeNull();

    // Higher stage: restatement keeps same event and appends 3rd revision
    const open3 = await openOrUpdateEarningsDelta(db, {
      thesisId: thesis.id,
      userId: user.id,
      input: EarningsDeltaOpenOrUpdateSchema.parse({
        op: "open_or_update",
        fiscalYear: 2026,
        fiscalPeriod: "Q1",
        stage: "restatement",
        sourceLabel: "FY26 Q1 10-Q/A Restatement",
        accession: "0001045810-26-000155",
        summary: "收入确认重述下调 1.2%，重新复核目标价。",
        idempotencyKey: "open-edst-q1-restatement",
      }),
    });
    expect(open3.delta.id).toBe(open1.delta.id);
    expect(open3.delta.latestStage).toBe("restatement");
    expect(open3.delta.revisions.map((r) => r.stage)).toEqual([
      "press_release",
      "filing_10q_10k",
      "restatement",
    ]);
    expect(open3.delta.preSnapshot).toEqual(frozenSnapshot);

    const listed = await listEarningsDeltas(db, thesis.id);
    expect(listed).toHaveLength(1);
    expect(listed[0]?.id).toBe(open1.delta.id);
  });

  it("records preForecastFrozen honestly when pre-earnings forecasts exist vs absent", async () => {
    const user = await registerPlainUser("13800010002", "ForecastTester");
    const thesis = await createThesis(
      db,
      { ticker: "EDFC", companyName: "Forecast Corp", sectorTag: "Cloud", currentPrice: 80 },
      user.id,
    );

    const fc = await createImmutableForecast(db, {
      userId: user.id,
      thesisId: thesis.id,
      question: "FY26 Q2 云业务增速是否高于 30%？",
      probabilities: [0.65, 0.35],
      resolveBy: "2027-08-01",
    });

    const opened = await openOrUpdateEarningsDelta(db, {
      thesisId: thesis.id,
      userId: user.id,
      input: EarningsDeltaOpenOrUpdateSchema.parse({
        op: "open_or_update",
        fiscalYear: 2026,
        fiscalPeriod: "Q2",
        stage: "press_release",
        sourceLabel: "FY26 Q2 Press Release",
        summary: "云业务同比增长 33%。",
        idempotencyKey: "open-edfc-q2-pr",
      }),
    });
    expect(opened.delta.preSnapshot.preForecastFrozen).toBe(true);
    expect(opened.delta.preSnapshot.frozenForecastIds).toEqual([fc.id]);
    expect(opened.delta.preSnapshot.frozenForecastQuestions).toEqual([
      "FY26 Q2 云业务增速是否高于 30%？",
    ]);
  });

  it("enforces idempotent replay on open_or_update and sign without duplicating audit logs or hypothesis events", async () => {
    const user = await registerPlainUser("13800010003", "IdempTester");
    const thesis = await createThesis(
      db,
      { ticker: "EDID", companyName: "Idempotent Corp", sectorTag: "Software", currentPrice: 100 },
      user.id,
    );
    const hyp = thesis.hypotheses[0];
    expect(hyp).toBeDefined();
    if (!hyp) return;

    const openInput = EarningsDeltaOpenOrUpdateSchema.parse({
      op: "open_or_update",
      fiscalYear: 2026,
      fiscalPeriod: "Q3",
      stage: "press_release",
      sourceLabel: "FY26 Q3 Press Release",
      summary: "订阅续费率提升至 122%。",
      idempotencyKey: "open-edid-q3-idemp",
    });
    const openFirst = await openOrUpdateEarningsDelta(db, {
      thesisId: thesis.id,
      userId: user.id,
      input: openInput,
    });
    const openReplay = await openOrUpdateEarningsDelta(db, {
      thesisId: thesis.id,
      userId: user.id,
      input: openInput,
    });
    expect(openFirst.created).toBe(true);
    expect(openReplay.created).toBe(false);
    expect(openReplay.idempotentReplay).toBe(true);
    expect(openReplay.delta).toEqual(openFirst.delta);
    expect(openReplay.delta.revisions).toHaveLength(1);

    const signInput = EarningsDeltaSignSchema.parse({
      op: "sign",
      deltaId: openFirst.delta.id,
      verdict: "upgrade",
      rationale: "核心续费与自由现金流全面超预期，验证长期复利假设。",
      postDelta: {
        nextBaseTarget: Math.round(thesis.valuation.base.targetPrice * 1.1 * 100) / 100,
        hypothesisUpdates: [
          {
            hypothesisId: hyp.id,
            title: hyp.title,
            verdict: "strengthened",
            evidence: "FY26 Q3 NRR 122%，经营利润率扩张 180bps",
          },
        ],
        kpiLinks: ["NRR"],
        guidanceVerdictIds: [],
      },
      applyHypothesisUpdates: true,
      idempotencyKey: "sign-edid-q3-idemp",
    });

    const signFirst = await signEarningsDelta(db, {
      thesisId: thesis.id,
      userId: user.id,
      input: signInput,
    });
    expect(signFirst.idempotentReplay).toBe(false);
    expect(signFirst.delta.status).toBe("signed");
    expect(signFirst.delta.postDelta.targetDeltaPct).toBeCloseTo(10, 1);

    const eventsAfterFirst = await db
      .select()
      .from(hypothesisStatusEventsTable)
      .where(eq(hypothesisStatusEventsTable.thesisId, thesis.id));
    const auditsAfterFirst = await db
      .select()
      .from(auditLogTable)
      .where(eq(auditLogTable.targetId, openFirst.delta.id));
    expect(auditsAfterFirst).toHaveLength(1);

    const signReplay = await signEarningsDelta(db, {
      thesisId: thesis.id,
      userId: user.id,
      input: signInput,
    });
    expect(signReplay.idempotentReplay).toBe(true);
    expect(signReplay.delta).toEqual(signFirst.delta);

    const eventsAfterReplay = await db
      .select()
      .from(hypothesisStatusEventsTable)
      .where(eq(hypothesisStatusEventsTable.thesisId, thesis.id));
    const auditsAfterReplay = await db
      .select()
      .from(auditLogTable)
      .where(eq(auditLogTable.targetId, openFirst.delta.id));
    expect(eventsAfterReplay).toHaveLength(eventsAfterFirst.length);
    expect(auditsAfterReplay).toHaveLength(1);

    const refreshedThesis = await getThesisById(db, thesis.id);
    expect(refreshedThesis?.hypotheses.find((h) => h.id === hyp.id)?.status).toBe("validated");

    // Signing with a DIFFERENT idempotencyKey on already signed delta rejects with 409
    await expect(
      signEarningsDelta(db, {
        thesisId: thesis.id,
        userId: user.id,
        input: EarningsDeltaSignSchema.parse({
          op: "sign",
          deltaId: openFirst.delta.id,
          verdict: "downgrade",
          rationale: "尝试覆盖已签字记录",
          idempotencyKey: "sign-edid-q3-other",
        }),
      }),
    ).rejects.toBeInstanceOf(EarningsDeltaError);
  });

  it("supports maintain and dissent as first-class outcomes and enforces dissentNote validation", async () => {
    const badDissent = EarningsDeltaSignSchema.safeParse({
      op: "sign",
      deltaId: "ed_dummy",
      verdict: "dissent",
      rationale: "团队多数意见上修，但存在重大分歧。",
      dissentNote: "  ",
      idempotencyKey: "bad-dissent-1",
    });
    expect(badDissent.success).toBe(false);
    if (!badDissent.success) {
      expect(badDissent.error.issues[0]?.message).toContain("保留少数派异议时请写明异议核心依据");
    }

    const okMaintain = EarningsDeltaSignSchema.safeParse({
      op: "sign",
      deltaId: "ed_dummy",
      verdict: "maintain",
      rationale: "单季波动在容忍区间内，维持原有假设与目标价。",
      idempotencyKey: "ok-maintain-1",
    });
    expect(okMaintain.success).toBe(true);

    const user = await registerPlainUser("13800010004", "VerdictTester");
    const thesis = await createThesis(
      db,
      { ticker: "EDVD", companyName: "Verdict Corp", sectorTag: "AI", currentPrice: 90 },
      user.id,
    );

    const q4 = await openOrUpdateEarningsDelta(db, {
      thesisId: thesis.id,
      userId: user.id,
      input: EarningsDeltaOpenOrUpdateSchema.parse({
        op: "open_or_update",
        fiscalYear: 2026,
        fiscalPeriod: "Q4",
        stage: "press_release",
        sourceLabel: "FY26 Q4 Release",
        summary: "大客户资本开支增速放缓引发内部分歧。",
        idempotencyKey: "open-edvd-q4",
      }),
    });
    const signedDissent = await signEarningsDelta(db, {
      thesisId: thesis.id,
      userId: user.id,
      input: EarningsDeltaSignSchema.parse({
        op: "sign",
        deltaId: q4.delta.id,
        verdict: "dissent",
        rationale: "主投维持原目标价，但少数派提示云厂 CAPEX 见顶风险。",
        dissentNote: "少数派认为 2027 年折旧压力将压制毛利率 200bps。",
        idempotencyKey: "sign-edvd-q4-dissent",
      }),
    });
    expect(signedDissent.delta.verdict).toBe("dissent");
    expect(signedDissent.delta.dissentNote).toContain("200bps");
  });

  it("computes deterministic replayHash invariant to object key order and sensitive to payload changes", () => {
    const baseInput = {
      formulaVersion: EARNINGS_DELTA_FORMULA_VERSION,
      thesisId: "th_1",
      fiscalYear: 2026,
      fiscalPeriod: "Q1" as const,
      preSnapshot: {
        capturedAt: "2026-05-01T00:00:00.000Z",
        currentPrice: 100,
        priorBaseTarget: 140,
        scenarioProbs: { bear: 0.25, base: 0.5, bull: 0.25 },
        hypotheses: [
          {
            id: "h1",
            title: "Margin",
            status: "watching" as const,
            metricLabel: "GM",
            threshold: ">70%",
          },
        ],
        preForecastFrozen: false,
        frozenForecastIds: [],
        frozenForecastQuestions: [],
      },
      revisions: [
        {
          stage: "press_release" as const,
          sourceLabel: "Q1 PR",
          accession: null,
          sourceUrl: null,
          summary: "In line",
          recordedAt: "2026-05-01T00:00:00.000Z",
          recordedBy: "u1",
          idempotencyKey: "k1",
        },
      ],
      comparisons: [
        {
          metric: "Revenue",
          unit: "USD B",
          basis: "gaap" as const,
          actual: 10,
          teamForecast: 9.8,
          managementGuidance: "9.5-10.0",
          guidanceVerdict: "beat" as const,
          note: "Solid",
        },
      ],
      postDelta: {
        nextBaseTarget: 145,
        targetDeltaPct: 3.57,
        hypothesisUpdates: [],
        kpiLinks: [],
        guidanceVerdictIds: [],
      },
      verdict: "maintain" as const,
      rationale: "业绩符合预期，维持判断。",
      dissentNote: "",
      signedBy: "u1",
    };

    const reorderedInput = {
      signedBy: baseInput.signedBy,
      dissentNote: baseInput.dissentNote,
      rationale: baseInput.rationale,
      verdict: baseInput.verdict,
      postDelta: {
        guidanceVerdictIds: [],
        kpiLinks: [],
        hypothesisUpdates: [],
        targetDeltaPct: 3.57,
        nextBaseTarget: 145,
      },
      comparisons: [
        {
          note: "Solid",
          guidanceVerdict: "beat" as const,
          managementGuidance: "9.5-10.0",
          teamForecast: 9.8,
          actual: 10,
          basis: "gaap" as const,
          unit: "USD B",
          metric: "Revenue",
        },
      ],
      revisions: baseInput.revisions,
      preSnapshot: {
        frozenForecastQuestions: [],
        frozenForecastIds: [],
        preForecastFrozen: false,
        hypotheses: baseInput.preSnapshot.hypotheses,
        scenarioProbs: { bull: 0.25, base: 0.5, bear: 0.25 },
        priorBaseTarget: 140,
        currentPrice: 100,
        capturedAt: "2026-05-01T00:00:00.000Z",
      },
      fiscalPeriod: baseInput.fiscalPeriod,
      fiscalYear: baseInput.fiscalYear,
      thesisId: baseInput.thesisId,
      formulaVersion: baseInput.formulaVersion,
    };

    const hashA = computeEarningsDeltaReplayHash(baseInput);
    const hashB = computeEarningsDeltaReplayHash(reorderedInput);
    expect(hashA).toBe(hashB);
    expect(hashA).toMatch(/^[a-f0-9]{64}$/);

    const hashChangedVerdict = computeEarningsDeltaReplayHash({
      ...baseInput,
      verdict: "upgrade",
    });
    const hashChangedRationale = computeEarningsDeltaReplayHash({
      ...baseInput,
      rationale: "业绩超预期，上修判断。",
    });
    const firstComparison = baseInput.comparisons[0];
    if (!firstComparison) throw new Error("Expected base comparison");
    const hashChangedComparison = computeEarningsDeltaReplayHash({
      ...baseInput,
      comparisons: [{ ...firstComparison, actual: 10.5 }],
    });
    expect(hashChangedVerdict).not.toBe(hashA);
    expect(hashChangedRationale).not.toBe(hashA);
    expect(hashChangedComparison).not.toBe(hashA);
  });

  it("reopens cleanly after sign, preserves signHistory, and replays old sign key without signing 10-Q", async () => {
    const user = await registerPlainUser("13800010011", "ReopenTester");
    const thesis = await createThesis(
      db,
      { ticker: "EDRO", companyName: "Reopen Corp", sectorTag: "Hardware", currentPrice: 100 },
      user.id,
    );

    const openPr = await openOrUpdateEarningsDelta(db, {
      thesisId: thesis.id,
      userId: user.id,
      input: EarningsDeltaOpenOrUpdateSchema.parse({
        op: "open_or_update",
        fiscalYear: 2026,
        fiscalPeriod: "Q1",
        stage: "press_release",
        sourceLabel: "FY26 Q1 PR",
        summary: "快报初步汇总",
        idempotencyKey: "ro-open-pr",
      }),
    });
    const prSignInput = EarningsDeltaSignSchema.parse({
      op: "sign",
      deltaId: openPr.delta.id,
      verdict: "maintain",
      rationale: "快报维持原判，待 10-Q 进一步复核现金流。",
      expectedRevisionCount: 1,
      idempotencyKey: "ro-sign-pr",
    });
    const signedPr = await signEarningsDelta(db, {
      thesisId: thesis.id,
      userId: user.id,
      input: prSignInput,
    });
    expect(signedPr.delta.signHistory).toHaveLength(1);
    expect(signedPr.delta.signHistory[0]?.idempotencyKey).toBe("ro-sign-pr");

    const reopened = await openOrUpdateEarningsDelta(db, {
      thesisId: thesis.id,
      userId: user.id,
      input: EarningsDeltaOpenOrUpdateSchema.parse({
        op: "open_or_update",
        fiscalYear: 2026,
        fiscalPeriod: "Q1",
        stage: "filing_10q_10k",
        sourceLabel: "FY26 Q1 10-Q",
        summary: "10-Q 披露经营现金流不及快报预期。",
        idempotencyKey: "ro-open-10q",
      }),
    });
    expect(reopened.delta.status).toBe("open");
    expect(reopened.delta.rationale).toBe("");
    expect(reopened.delta.dissentNote).toBe("");
    expect(reopened.delta.signHistory).toHaveLength(1);
    expect(reopened.delta.signHistory[0]?.replayHash).toBe(signedPr.delta.replayHash);

    // Retrying old press-release sign key returns replay WITHOUT signing the reopened 10-Q
    const replayedOldSign = await signEarningsDelta(db, {
      thesisId: thesis.id,
      userId: user.id,
      input: prSignInput,
    });
    expect(replayedOldSign.idempotentReplay).toBe(true);
    expect(replayedOldSign.delta.status).toBe("open");
    expect(replayedOldSign.delta.signHistory).toHaveLength(1);

    // Stale expectedRevisionCount (1 vs actual 2) throws 409 STALE_REVISION
    await expect(
      signEarningsDelta(db, {
        thesisId: thesis.id,
        userId: user.id,
        input: EarningsDeltaSignSchema.parse({
          op: "sign",
          deltaId: openPr.delta.id,
          verdict: "downgrade",
          rationale: "基于过时修订版本提交签字应被拦截。",
          expectedRevisionCount: 1,
          idempotencyKey: "ro-sign-10q-stale",
        }),
      }),
    ).rejects.toMatchObject({ code: "STALE_REVISION", status: 409 });

    // Lower-stage (press_release after filing_10q_10k) throws 409 INVALID_STAGE
    await expect(
      openOrUpdateEarningsDelta(db, {
        thesisId: thesis.id,
        userId: user.id,
        input: EarningsDeltaOpenOrUpdateSchema.parse({
          op: "open_or_update",
          fiscalYear: 2026,
          fiscalPeriod: "Q1",
          stage: "press_release",
          sourceLabel: "Backdated PR",
          summary: "试图回退阶段",
          idempotencyKey: "ro-open-backdate",
        }),
      }),
    ).rejects.toMatchObject({ code: "INVALID_STAGE", status: 409 });
  });

  it("detects IDEMPOTENCY_CONFLICT on open_or_update and sign, and distinguishes omitted vs empty comparisons", async () => {
    const user = await registerPlainUser("13800010012", "ConflictTester");
    const thesis = await createThesis(
      db,
      { ticker: "EDCF", companyName: "Conflict Corp", sectorTag: "Cloud", currentPrice: 120 },
      user.id,
    );

    const open1 = await openOrUpdateEarningsDelta(db, {
      thesisId: thesis.id,
      userId: user.id,
      input: EarningsDeltaOpenOrUpdateSchema.parse({
        op: "open_or_update",
        fiscalYear: 2026,
        fiscalPeriod: "Q2",
        stage: "press_release",
        sourceLabel: "FY26 Q2 PR",
        summary: "初始摘要",
        comparisons: [
          {
            metric: "Revenue",
            unit: "USD B",
            basis: "gaap",
            actual: 8.5,
            teamForecast: 8.2,
            managementGuidance: "$8.0B-$8.4B",
            guidanceVerdict: "beat",
            note: "稳健",
          },
        ],
        idempotencyKey: "cf-open-1",
      }),
    });
    expect(open1.delta.comparisons).toHaveLength(1);

    // Same open idempotencyKey with different summary -> 409 IDEMPOTENCY_CONFLICT
    await expect(
      openOrUpdateEarningsDelta(db, {
        thesisId: thesis.id,
        userId: user.id,
        input: EarningsDeltaOpenOrUpdateSchema.parse({
          op: "open_or_update",
          fiscalYear: 2026,
          fiscalPeriod: "Q2",
          stage: "press_release",
          sourceLabel: "FY26 Q2 PR",
          summary: "篡改后的不同摘要",
          idempotencyKey: "cf-open-1",
        }),
      }),
    ).rejects.toMatchObject({ code: "IDEMPOTENCY_CONFLICT", status: 409 });

    // Omitted comparisons retains existing comparisons
    const retained = await openOrUpdateEarningsDelta(db, {
      thesisId: thesis.id,
      userId: user.id,
      input: EarningsDeltaOpenOrUpdateSchema.parse({
        op: "open_or_update",
        fiscalYear: 2026,
        fiscalPeriod: "Q2",
        stage: "filing_10q_10k",
        sourceLabel: "FY26 Q2 10-Q",
        summary: "未传 comparisons 应保留原值",
        idempotencyKey: "cf-open-2",
      }),
    });
    expect(retained.delta.comparisons).toHaveLength(1);

    // Explicit comparisons: [] clears comparisons
    const cleared = await openOrUpdateEarningsDelta(db, {
      thesisId: thesis.id,
      userId: user.id,
      input: EarningsDeltaOpenOrUpdateSchema.parse({
        op: "open_or_update",
        fiscalYear: 2026,
        fiscalPeriod: "Q2",
        stage: "filing_10q_10k",
        sourceLabel: "FY26 Q2 10-Q Clear",
        summary: "显式空数组清空对比表",
        comparisons: [],
        idempotencyKey: "cf-open-3",
      }),
    });
    expect(cleared.delta.comparisons).toEqual([]);

    await signEarningsDelta(db, {
      thesisId: thesis.id,
      userId: user.id,
      input: EarningsDeltaSignSchema.parse({
        op: "sign",
        deltaId: open1.delta.id,
        verdict: "maintain",
        rationale: "原签字结论",
        idempotencyKey: "cf-sign-1",
      }),
    });

    // Same sign idempotencyKey with different verdict/rationale -> 409 IDEMPOTENCY_CONFLICT
    await expect(
      signEarningsDelta(db, {
        thesisId: thesis.id,
        userId: user.id,
        input: EarningsDeltaSignSchema.parse({
          op: "sign",
          deltaId: open1.delta.id,
          verdict: "upgrade",
          rationale: "用相同幂等键篡改签字结论",
          idempotencyKey: "cf-sign-1",
        }),
      }),
    ).rejects.toMatchObject({ code: "IDEMPOTENCY_CONFLICT", status: 409 });
  });

  it("preserves hypothesis note on empty evidence and rejects duplicate or unknown hypothesisId", async () => {
    const user = await registerPlainUser("13800010013", "HypTester");
    const thesis = await createThesis(
      db,
      { ticker: "EDHY", companyName: "Hyp Corp", sectorTag: "SaaS", currentPrice: 80 },
      user.id,
    );
    const hyp = thesis.hypotheses[0];
    expect(hyp).toBeDefined();
    if (!hyp) return;

    await db
      .update(hypothesesTable)
      .set({ note: "原始核心研究备注" })
      .where(eq(hypothesesTable.id, hyp.id));

    const opened = await openOrUpdateEarningsDelta(db, {
      thesisId: thesis.id,
      userId: user.id,
      input: EarningsDeltaOpenOrUpdateSchema.parse({
        op: "open_or_update",
        fiscalYear: 2026,
        fiscalPeriod: "Q3",
        stage: "press_release",
        sourceLabel: "FY26 Q3 PR",
        summary: "验证假设更新保护逻辑",
        idempotencyKey: "hy-open-1",
      }),
    });

    // Unknown hypothesisId -> 400 INVALID_HYPOTHESIS
    await expect(
      signEarningsDelta(db, {
        thesisId: thesis.id,
        userId: user.id,
        input: EarningsDeltaSignSchema.parse({
          op: "sign",
          deltaId: opened.delta.id,
          verdict: "upgrade",
          rationale: "引用不存在的假设 ID 应报错",
          postDelta: {
            nextBaseTarget: null,
            hypothesisUpdates: [
              {
                hypothesisId: "hyp_nonexistent",
                title: "Ghost",
                verdict: "strengthened",
                evidence: "",
              },
            ],
            kpiLinks: [],
            guidanceVerdictIds: [],
          },
          applyHypothesisUpdates: true,
          idempotencyKey: "hy-sign-unknown",
        }),
      }),
    ).rejects.toMatchObject({ code: "INVALID_HYPOTHESIS", status: 400 });

    // Duplicate hypothesisId -> 400 INVALID_HYPOTHESIS
    await expect(
      signEarningsDelta(db, {
        thesisId: thesis.id,
        userId: user.id,
        input: EarningsDeltaSignSchema.parse({
          op: "sign",
          deltaId: opened.delta.id,
          verdict: "upgrade",
          rationale: "重复假设 ID 应报错",
          postDelta: {
            nextBaseTarget: null,
            hypothesisUpdates: [
              { hypothesisId: hyp.id, title: hyp.title, verdict: "strengthened", evidence: "" },
              { hypothesisId: hyp.id, title: hyp.title, verdict: "weakened", evidence: "" },
            ],
            kpiLinks: [],
            guidanceVerdictIds: [],
          },
          applyHypothesisUpdates: true,
          idempotencyKey: "hy-sign-dup",
        }),
      }),
    ).rejects.toMatchObject({ code: "INVALID_HYPOTHESIS", status: 400 });

    // Empty evidence preserves existing note
    const signed = await signEarningsDelta(db, {
      thesisId: thesis.id,
      userId: user.id,
      input: EarningsDeltaSignSchema.parse({
        op: "sign",
        deltaId: opened.delta.id,
        verdict: "upgrade",
        rationale: "空 evidence 不应清空既有研究备注",
        postDelta: {
          nextBaseTarget: null,
          hypothesisUpdates: [
            { hypothesisId: hyp.id, title: hyp.title, verdict: "strengthened", evidence: "   " },
          ],
          kpiLinks: [],
          guidanceVerdictIds: [],
        },
        applyHypothesisUpdates: true,
        idempotencyKey: "hy-sign-ok",
      }),
    });
    expect(signed.delta.signHistory[0]?.appliedHypothesisCount).toBe(1);
    const refreshed = await getThesisById(db, thesis.id);
    const updatedHyp = refreshed?.hypotheses.find((h) => h.id === hyp.id);
    expect(updatedHyp?.status).toBe("validated");
    expect(updatedHyp?.note).toBe("原始核心研究备注");
  });

  it("serializes concurrent sign calls cleanly for both same-key replay and different-key races", async () => {
    const user = await registerPlainUser("13800010014", "RaceTester");
    const thesis = await createThesis(
      db,
      { ticker: "EDRC", companyName: "Race Corp", sectorTag: "Fintech", currentPrice: 95 },
      user.id,
    );
    const hyp = thesis.hypotheses[0];
    expect(hyp).toBeDefined();
    if (!hyp) return;

    const d1 = await openOrUpdateEarningsDelta(db, {
      thesisId: thesis.id,
      userId: user.id,
      input: EarningsDeltaOpenOrUpdateSchema.parse({
        op: "open_or_update",
        fiscalYear: 2026,
        fiscalPeriod: "Q1",
        stage: "press_release",
        sourceLabel: "Q1 PR",
        summary: "并发同幂等键测试",
        idempotencyKey: "race-open-q1",
      }),
    });
    const sameSign = EarningsDeltaSignSchema.parse({
      op: "sign",
      deltaId: d1.delta.id,
      verdict: "upgrade",
      rationale: "并发重复提交同一签字幂等键",
      postDelta: {
        nextBaseTarget: null,
        hypothesisUpdates: [
          { hypothesisId: hyp.id, title: hyp.title, verdict: "strengthened", evidence: "Q1 beat" },
        ],
        kpiLinks: [],
        guidanceVerdictIds: [],
      },
      applyHypothesisUpdates: true,
      idempotencyKey: "race-sign-same",
    });
    const eventsBefore = await db
      .select()
      .from(hypothesisStatusEventsTable)
      .where(eq(hypothesisStatusEventsTable.thesisId, thesis.id));
    const [r1, r2] = await Promise.all([
      signEarningsDelta(db, { thesisId: thesis.id, userId: user.id, input: sameSign }),
      signEarningsDelta(db, { thesisId: thesis.id, userId: user.id, input: sameSign }),
    ]);
    expect([r1.idempotentReplay, r2.idempotentReplay].sort()).toEqual([false, true]);
    const audits = await db
      .select()
      .from(auditLogTable)
      .where(eq(auditLogTable.targetId, d1.delta.id));
    const eventsAfter = await db
      .select()
      .from(hypothesisStatusEventsTable)
      .where(eq(hypothesisStatusEventsTable.thesisId, thesis.id));
    expect(audits).toHaveLength(1);
    expect(eventsAfter.length - eventsBefore.length).toBe(1);

    // Concurrent different keys -> 1 succeeds, 1 rejects with ALREADY_SIGNED
    const d2 = await openOrUpdateEarningsDelta(db, {
      thesisId: thesis.id,
      userId: user.id,
      input: EarningsDeltaOpenOrUpdateSchema.parse({
        op: "open_or_update",
        fiscalYear: 2026,
        fiscalPeriod: "Q2",
        stage: "press_release",
        sourceLabel: "Q2 PR",
        summary: "并发异幂等键测试",
        idempotencyKey: "race-open-q2",
      }),
    });
    const settled = await Promise.allSettled([
      signEarningsDelta(db, {
        thesisId: thesis.id,
        userId: user.id,
        input: EarningsDeltaSignSchema.parse({
          op: "sign",
          deltaId: d2.delta.id,
          verdict: "maintain",
          rationale: "签字竞争者 A",
          idempotencyKey: "race-sign-diff-a",
        }),
      }),
      signEarningsDelta(db, {
        thesisId: thesis.id,
        userId: user.id,
        input: EarningsDeltaSignSchema.parse({
          op: "sign",
          deltaId: d2.delta.id,
          verdict: "downgrade",
          rationale: "签字竞争者 B",
          idempotencyKey: "race-sign-diff-b",
        }),
      }),
    ]);
    const fulfilled = settled.filter((s) => s.status === "fulfilled");
    const rejected = settled.filter((s) => s.status === "rejected");
    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(1);
    if (rejected[0]?.status === "rejected") {
      expect(rejected[0].reason).toMatchObject({ code: "ALREADY_SIGNED", status: 409 });
    }
  });
});

describe("Earnings Delta Fail-Closed RLS Isolation (PGlite NOBYPASSRLS)", () => {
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

  async function registerInSystem(phone: string, displayName: string) {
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

  it("isolates Tenant B completely, allows viewer SELECT only, and allows org analyst INSERT/UPDATE", async () => {
    const owner = await registerInSystem("+8613800091001", "EDOwner");
    const tenantB = await registerInSystem("+8613800091002", "EDTenantB");
    const viewer = await registerInSystem("+8613800091003", "EDViewer");
    const analyst = await registerInSystem("+8613800091004", "EDAnalyst");

    const seeded = await withTenantContext(db, owner.id, async (tx) => {
      const thesis = await createThesis(
        tx,
        { ticker: "EDRL", companyName: "RLS Delta Corp", sectorTag: "Tech", currentPrice: 110 },
        owner.id,
      );
      const created = await openOrUpdateEarningsDelta(tx, {
        thesisId: thesis.id,
        userId: owner.id,
        input: EarningsDeltaOpenOrUpdateSchema.parse({
          op: "open_or_update",
          fiscalYear: 2026,
          fiscalPeriod: "Q1",
          stage: "press_release",
          sourceLabel: "Owner PR",
          summary: "Owner initial summary",
          idempotencyKey: "rls-owner-q1-pr",
        }),
      });
      const org = await createOrganization(tx, { name: "ED RLS Desk", createdBy: owner.id });
      const invViewer = await createOrgInvitation(tx, {
        orgId: org.id,
        inviteeUserId: viewer.id,
        role: "viewer",
        invitedBy: owner.id,
      });
      const invAnalyst = await createOrgInvitation(tx, {
        orgId: org.id,
        inviteeUserId: analyst.id,
        role: "analyst",
        invitedBy: owner.id,
      });
      await assignThesisToOrganization(tx, {
        thesisId: thesis.id,
        userId: owner.id,
        orgId: org.id,
      });
      return {
        thesisId: thesis.id,
        deltaId: created.delta.id,
        invViewerId: invViewer.id,
        invAnalystId: invAnalyst.id,
      };
    });

    await withTenantContext(db, viewer.id, (tx) =>
      acceptOrgInvitation(tx, { userId: viewer.id, invitationId: seeded.invViewerId }),
    );
    await withTenantContext(db, analyst.id, (tx) =>
      acceptOrgInvitation(tx, { userId: analyst.id, invitationId: seeded.invAnalystId }),
    );

    // Tenant B sees 0 rows and cannot insert or update
    await withTenantContext(db, tenantB.id, async (tx) => {
      const rows = await tx.select().from(earningsDeltasTable);
      expect(rows).toHaveLength(0);
      const upd = await tx
        .update(earningsDeltasTable)
        .set({ rationale: "hijack" })
        .where(eq(earningsDeltasTable.id, seeded.deltaId))
        .returning();
      expect(upd).toHaveLength(0);
    });
    await expect(
      withTenantContext(db, tenantB.id, async (tx) => {
        await tx.insert(earningsDeltasTable).values({
          id: "ed_b_hijack",
          thesisId: seeded.thesisId,
          fiscalYear: 2026,
          fiscalPeriod: "Q2",
          preSnapshotJson: {
            capturedAt: "2026-05-01T00:00:00.000Z",
            currentPrice: 110,
            priorBaseTarget: 150,
            scenarioProbs: { bear: 0.25, base: 0.5, bull: 0.25 },
            hypotheses: [],
            preForecastFrozen: false,
            frozenForecastIds: [],
            frozenForecastQuestions: [],
          },
          postDeltaJson: {
            nextBaseTarget: null,
            targetDeltaPct: null,
            hypothesisUpdates: [],
            kpiLinks: [],
            guidanceVerdictIds: [],
          },
          createdBy: tenantB.id,
        });
      }),
    ).rejects.toThrow();

    // Org viewer: SELECT succeeds, UPDATE affects 0 rows, INSERT blocked by RLS
    await withTenantContext(db, viewer.id, async (tx) => {
      const rows = await listEarningsDeltas(tx, seeded.thesisId);
      expect(rows).toHaveLength(1);
      const upd = await tx
        .update(earningsDeltasTable)
        .set({ rationale: "viewer-tamper" })
        .where(eq(earningsDeltasTable.id, seeded.deltaId))
        .returning();
      expect(upd).toHaveLength(0);
    });
    await expect(
      withTenantContext(db, viewer.id, async (tx) => {
        await tx.insert(earningsDeltasTable).values({
          id: "ed_viewer_bad",
          thesisId: seeded.thesisId,
          fiscalYear: 2026,
          fiscalPeriod: "Q3",
          preSnapshotJson: {
            capturedAt: "2026-05-01T00:00:00.000Z",
            currentPrice: 110,
            priorBaseTarget: 150,
            scenarioProbs: { bear: 0.25, base: 0.5, bull: 0.25 },
            hypotheses: [],
            preForecastFrozen: false,
            frozenForecastIds: [],
            frozenForecastQuestions: [],
          },
          postDeltaJson: {
            nextBaseTarget: null,
            targetDeltaPct: null,
            hypothesisUpdates: [],
            kpiLinks: [],
            guidanceVerdictIds: [],
          },
          createdBy: viewer.id,
        });
      }),
    ).rejects.toThrow();

    // Org analyst: UPDATE existing event and INSERT new period both succeed
    const analystUpdated = await withTenantContext(db, analyst.id, (tx) =>
      openOrUpdateEarningsDelta(tx, {
        thesisId: seeded.thesisId,
        userId: analyst.id,
        input: EarningsDeltaOpenOrUpdateSchema.parse({
          op: "open_or_update",
          fiscalYear: 2026,
          fiscalPeriod: "Q1",
          stage: "filing_10q_10k",
          sourceLabel: "Analyst 10-Q Review",
          summary: "Analyst verified 10-Q cash flow",
          idempotencyKey: "rls-analyst-q1-10q",
        }),
      }),
    );
    expect(analystUpdated.delta.revisions).toHaveLength(2);
    expect(analystUpdated.delta.latestStage).toBe("filing_10q_10k");

    const analystInserted = await withTenantContext(db, analyst.id, (tx) =>
      openOrUpdateEarningsDelta(tx, {
        thesisId: seeded.thesisId,
        userId: analyst.id,
        input: EarningsDeltaOpenOrUpdateSchema.parse({
          op: "open_or_update",
          fiscalYear: 2026,
          fiscalPeriod: "Q2",
          stage: "press_release",
          sourceLabel: "Analyst Q2 PR",
          summary: "Analyst opened Q2 change order",
          idempotencyKey: "rls-analyst-q2-pr",
        }),
      }),
    );
    expect(analystInserted.created).toBe(true);
    expect(analystInserted.delta.fiscalPeriod).toBe("Q2");
  });

  it("never leaks owner private forecasts into org-shared preSnapshot while freezing confirmed period guidance identically", async () => {
    const owner = await registerInSystem("+8613800091011", "OrgPrivOwner");
    const analyst = await registerInSystem("+8613800091012", "OrgPrivAnalyst");

    const seeded = await withTenantContext(db, owner.id, async (tx) => {
      const thesis = await createThesis(
        tx,
        { ticker: "EDPR", companyName: "Org Privacy Corp", sectorTag: "Tech", currentPrice: 150 },
        owner.id,
      );
      const org = await createOrganization(tx, { name: "Privacy Desk", createdBy: owner.id });
      const inv = await createOrgInvitation(tx, {
        orgId: org.id,
        inviteeUserId: analyst.id,
        role: "analyst",
        invitedBy: owner.id,
      });
      await assignThesisToOrganization(tx, {
        thesisId: thesis.id,
        userId: owner.id,
        orgId: org.id,
      });
      await createImmutableForecast(tx, {
        userId: owner.id,
        thesisId: thesis.id,
        question: "OWNER_SECRET_PRIVATE_FORECAST_DO_NOT_LEAK",
        probabilities: [0.7, 0.3],
        resolveBy: "2027-06-01",
      });
      await tx.insert(guidanceCommitmentsTable).values({
        id: "gc_edpr_q4",
        thesisId: thesis.id,
        createdBy: owner.id,
        metric: "revenue",
        customLabel: "FY26 Q4 Revenue Guidance $15B-$16B",
        basis: "gaap",
        unit: "usd",
        currency: "USD",
        targetFiscalYear: 2026,
        targetFiscalPeriod: "Q4",
        issuedOn: "2026-08-15",
        low: 15,
        high: 16,
        sourceKind: "manual",
        quote: "We expect Q4 revenue between $15B and $16B.",
        status: "confirmed",
        confirmedBy: owner.id,
        confirmedAt: new Date(),
      });
      return { thesisId: thesis.id, invId: inv.id };
    });

    await withTenantContext(db, analyst.id, (tx) =>
      acceptOrgInvitation(tx, { userId: analyst.id, invitationId: seeded.invId }),
    );

    const ownerOpened = await withTenantContext(db, owner.id, (tx) =>
      openOrUpdateEarningsDelta(tx, {
        thesisId: seeded.thesisId,
        userId: owner.id,
        input: EarningsDeltaOpenOrUpdateSchema.parse({
          op: "open_or_update",
          fiscalYear: 2026,
          fiscalPeriod: "Q4",
          stage: "press_release",
          sourceLabel: "Org Q4 PR",
          summary: "组织共享标的快报",
          idempotencyKey: "org-priv-q4-owner",
        }),
      }),
    );

    expect(ownerOpened.delta.preSnapshot.preForecastFrozen).toBe(true);
    expect(ownerOpened.delta.preSnapshot.frozenForecastIds).toEqual(["gc_edpr_q4"]);
    expect(ownerOpened.delta.preSnapshot.frozenForecastQuestions).toEqual([
      "FY26 Q4 Revenue Guidance $15B-$16B",
    ]);
    expect(ownerOpened.delta.preSnapshot.frozenForecastQuestions.join(" ")).not.toContain(
      "OWNER_SECRET_PRIVATE_FORECAST_DO_NOT_LEAK",
    );

    // Org analyst reading the delta sees the exact same thesis-level guidance and zero private forecast leakage
    const analystListed = await withTenantContext(db, analyst.id, (tx) =>
      listEarningsDeltas(tx, seeded.thesisId),
    );
    expect(analystListed[0]?.preSnapshot).toEqual(ownerOpened.delta.preSnapshot);
  });
});

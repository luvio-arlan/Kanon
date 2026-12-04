import { desc, eq, sql } from "drizzle-orm";
import {
  INTAKE_LOCAL_ONLY_MARKER,
  type IntakeMetric,
  intakeFinancialYear,
  intakeGuidanceInput,
  invalidIntake,
} from "../../../contracts/intel";
import { manualGrossProfit } from "../../../math/models/manual-financials";
import type { SecAnnualFinancial, SecSnapshot } from "../../../schemas/research";
import type { KanonDb } from "../../client";
import type { intakeCandidatesTable, intakeDocumentsTable } from "../../schema";
import { fxRatesDailyTable } from "../../schema";
import { createResearchNote } from "../library/research-notes-store";
import { getSecSnapshotForUser, upsertUserSecOverride } from "../sec/user-sec-overrides-store";
import { createGuidanceDraft } from "./guidance-store";

export type IntakeDocRow = typeof intakeDocumentsTable.$inferSelect;
export type IntakeCandRow = typeof intakeCandidatesTable.$inferSelect;

function outboundPrefix(doc: IntakeDocRow) {
  return doc.authorized && doc.llmOutboundAllowed ? "" : `${INTAKE_LOCAL_ONLY_MARKER}\n`;
}

function formatValueSummary(cand: IntakeCandRow): string {
  if (cand.value === null) return "未量化";
  if (cand.unit === "pct") return `${cand.value}%`;
  if (cand.unit === "per_share") return `${cand.currency} ${cand.value}/股`;
  return `${cand.currency} ${cand.value.toLocaleString("en-US")}`;
}

export async function adoptIntoResearchNote(
  tx: KanonDb,
  params: { thesisId: string; userId: string; doc: IntakeDocRow; cand: IntakeCandRow },
): Promise<string> {
  const { doc, cand } = params;
  const valStr = formatValueSummary(cand);
  const note = await createResearchNote(tx, {
    thesisId: params.thesisId,
    userId: params.userId,
    input: {
      kind: doc.sourceKind === "earnings_transcript" ? "earnings_call" : "filing_note",
      periodLabel: cand.period.slice(0, 32),
      title: `${doc.title} · ${cand.tableOrRow}`.slice(0, 120),
      content: `${outboundPrefix(doc)}[${cand.docVersion} · P.${cand.page} · ${cand.tableOrRow}]\n${cand.metric} (${cand.basis}): ${valStr}\n\n${cand.quote}`,
      guidanceMetric: cand.metric.slice(0, 80),
      guidancePromised: valStr.slice(0, 160),
      guidanceDelivered: "",
    },
  });
  return note.id;
}

const FINANCIAL_FIELD_MAP: Readonly<Partial<Record<IntakeMetric, keyof SecAnnualFinancial>>> = {
  revenue: "revenue",
  gross_profit: "grossProfit",
  gross_margin: "grossMarginPct",
  operating_income: "operatingIncome",
  net_income: "netIncome",
  diluted_eps: "dilutedEps",
  free_cash_flow: "freeCashFlow",
  capex: "capex",
  cash: "cashAndEquiv",
  total_debt: "totalDebt",
};

export async function adoptIntoGuidanceCommitment(
  tx: KanonDb,
  params: {
    thesisId: string;
    securityId?: string | null;
    userId: string;
    doc: IntakeDocRow;
    cand: IntakeCandRow;
  },
): Promise<string> {
  const { doc, cand } = params;
  const input = intakeGuidanceInput(cand, doc, outboundPrefix(doc));
  const draft = await createGuidanceDraft(tx, {
    thesisId: params.thesisId,
    securityId: params.securityId ?? null,
    createdBy: params.userId,
    input,
  });
  return draft.id;
}

function updateNative(
  merged: SecAnnualFinancial,
  prior: SecAnnualFinancial,
  field: keyof SecAnnualFinancial,
  native: number,
  fx: number,
  adr: number,
) {
  if (["revenue", "netIncome", "freeCashFlow", "dilutedEps"].includes(field)) {
    const fromUsd = (n: number | null) => (n === null ? null : n / fx);
    const existing = prior.nativeValues ?? {
      revenue: fromUsd(prior.revenue),
      netIncome: fromUsd(prior.netIncome),
      freeCashFlow: fromUsd(prior.freeCashFlow),
      dilutedEps: prior.dilutedEps === null ? null : prior.dilutedEps / fx / adr,
      dilutedShares: prior.dilutedShares == null ? null : prior.dilutedShares * adr,
    };
    merged.nativeValues = { ...existing, [field]: native };
  }
}
function updateDerived(merged: SecAnnualFinancial, field: keyof SecAnnualFinancial, value: number) {
  if (field === "grossMarginPct" && merged.revenue !== null)
    merged.grossProfit = manualGrossProfit(merged.revenue, value);
  if (
    merged.revenue !== null &&
    merged.revenue > 0 &&
    merged.grossProfit !== null &&
    (field === "revenue" || field === "grossProfit")
  ) {
    merged.grossMarginPct = Number(((merged.grossProfit / merged.revenue) * 100).toFixed(2));
  }
}
function mergeAnnualRows(
  rows: readonly SecAnnualFinancial[],
  fiscalYear: string,
  cand: IntakeCandRow,
  native: number,
  fx: number,
  adr: number,
): SecAnnualFinancial[] {
  const field = FINANCIAL_FIELD_MAP[cand.metric];
  if (!field) {
    invalidIntake("UNSUPPORTED_FINANCIAL_METRIC", `指标 ${cand.metric} 无法映射。`);
  }
  const blank: SecAnnualFinancial = {
    fiscalYear,
    revenue: null,
    grossProfit: null,
    grossMarginPct: null,
    netIncome: null,
    operatingCashFlow: null,
    capex: null,
    freeCashFlow: null,
    dilutedEps: null,
  };
  const next = [...rows];
  const idx = next.findIndex((r) => r.fiscalYear === fiscalYear);
  const prior = next[idx] ?? blank;
  const usd = native * fx;
  const value =
    field === "grossMarginPct"
      ? native
      : field === "dilutedEps"
        ? Number((usd * adr).toFixed(2))
        : usd;
  const merged: SecAnnualFinancial = { ...prior, [field]: value };
  updateDerived(merged, field, value);
  updateNative(merged, prior, field, native, fx, adr);
  if (idx >= 0) next[idx] = merged;
  else next.push(merged);
  return next.sort((a, b) => a.fiscalYear.localeCompare(b.fiscalYear));
}

async function resolveFx(tx: KanonDb, currency: string, current: SecSnapshot | null) {
  if (current?.annuals.length && (current.reportingCurrency ?? "USD").toUpperCase() !== currency)
    invalidIntake("CURRENCY_MISMATCH", "候选币种与现有财报快照币种不一致，拒绝混币写入。");
  if (currency === "USD") return 1;
  const rate = current?.fxToUsd;
  if (current?.reportingCurrency?.toUpperCase() === currency && rate && rate > 0 && rate !== 1)
    return rate;
  const [row] = await tx
    .select()
    .from(fxRatesDailyTable)
    .where(eq(fxRatesDailyTable.currency, currency))
    .orderBy(desc(fxRatesDailyTable.rateDate))
    .limit(1);
  if (row && Number.isFinite(row.usdPerUnit) && row.usdPerUnit > 0) return row.usdPerUnit;
  return invalidIntake(
    "CURRENCY_CONVERSION_REQUIRED",
    "非美元财报指标缺少有效汇率换算，请先同步汇率或采纳至研究纪要。",
  );
}

function annualFacts(row: SecAnnualFinancial | undefined) {
  if (!row) return [];
  return Object.values(FINANCIAL_FIELD_MAP).flatMap((field) => {
    const value = row[field];
    if (typeof value !== "number") return [];
    const metric = field.charAt(0).toUpperCase() + field.slice(1);
    const valueFormatted = field === "grossMarginPct" ? `${value}%` : `USD ${value}`;
    return [
      {
        metric,
        label: metric,
        valueFormatted,
        period: row.fiscalYear,
        sourceTag: `manual:${metric}`,
      },
    ];
  });
}

export async function adoptIntoManualFinancial(
  tx: KanonDb,
  params: { userId: string; ticker: string; companyName: string; cand: IntakeCandRow },
): Promise<string> {
  const { cand } = params;
  const fiscalYear = intakeFinancialYear(cand);
  if (cand.value === null)
    invalidIntake("INVALID_FINANCIAL_CANDIDATE", "采纳至财报快照需要明确的数值。");
  const ticker = params.ticker.trim().toUpperCase();
  await tx.execute(
    sql`SELECT pg_advisory_xact_lock(hashtext(${`sec_override:${params.userId}:${ticker}`}))`,
  );
  const current = await getSecSnapshotForUser(tx, ticker, params.userId);
  const pct = cand.unit === "pct";
  const reportingCurrency = pct
    ? (current?.reportingCurrency ?? "USD")
    : cand.currency.trim().toUpperCase();
  const fxToUsd = pct ? (current?.fxToUsd ?? 1) : await resolveFx(tx, reportingCurrency, current);
  const adrRatio = current?.adrRatio ?? 1;
  const annuals = mergeAnnualRows(
    current?.annuals ?? [],
    fiscalYear,
    cand,
    cand.value,
    fxToUsd,
    adrRatio,
  );
  const snapshot: SecSnapshot = {
    ticker,
    cik: current?.cik ?? `MANUAL-${ticker}`,
    entityName: current?.entityName ?? params.companyName,
    source: "manual-verified",
    reportingCurrency,
    fxToUsd,
    adrRatio,
    fetchedAt: new Date().toISOString(),
    filings: current?.filings ?? [],
    facts: annualFacts(annuals.at(-1)),
    annuals,
    quarterlies: current?.quarterlies ?? [],
    insiderSummary: current?.insiderSummary ?? null,
  };
  await upsertUserSecOverride(tx, params.userId, snapshot);
  return `sec_override:${ticker}:${fiscalYear}:${cand.metric}`;
}

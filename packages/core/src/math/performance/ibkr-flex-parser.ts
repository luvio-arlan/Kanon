import type { IbkrReconciliationReportSchema } from "../../contracts/analytics/ibkr-contracts";
import { normalizeCanonicalTicker } from "../../schemas/research";
import { type DailyFxRatePoint, resolveCrossFxRateOnDate } from "./fx-attribution";
import type { parseIbkrFlexReport } from "./ibkr/parse";
import {
  type ReplayTxInput,
  replayLedgerTransactions,
  type SplitActionInput,
} from "./ledger-replay";

export { FLEX_REPORT_UNREADABLE_MESSAGE, FlexReportError } from "./ibkr/flex-report-error";
export { parseIbkrFlexReport } from "./ibkr/parse";

type Report = ReturnType<typeof IbkrReconciliationReportSchema.parse>;
interface Input {
  parsed: ReturnType<typeof parseIbkrFlexReport>;
  existingTransactions: readonly ReplayTxInput[];
  existingExternalRefs: Iterable<string>;
  splitsByTicker: ReadonlyMap<string, readonly SplitActionInput[]>;
  baseCurrency: string;
  fxRatesByCurrency: ReadonlyMap<string, readonly DailyFxRatePoint[]>;
  asOfDate: string;
  expectedEndingCash?: number;
  expectedPositions?: Array<{ ticker: string; shares: number }>;
}
function resolveFx(
  input: Input,
  t: Input["parsed"]["trades"][number],
): Report["newTrades"][number] {
  const identity = t.tradeCurrency === input.baseCurrency;
  const broker = !identity && t.fxToBase !== null;
  const rate = broker
    ? t.fxToBase
    : resolveCrossFxRateOnDate(
        t.tradeCurrency,
        input.baseCurrency,
        t.tradeDate,
        input.fxRatesByCurrency,
      );
  const fxSource = identity ? "identity" : broker ? "broker" : "ecb_reference";
  return { ...t, fxToBase: rate, fxSource: rate === null ? null : fxSource };
}
function resolveTrades(input: Input, report: Report) {
  const refs = new Set(input.existingExternalRefs);
  const replay: ReplayTxInput[] = [];
  let totalFees = 0;
  const counted = new Set<string>();
  for (const t of input.parsed.trades) {
    const resolved = resolveFx(input, t);
    const rate = resolved.fxToBase;
    if (!counted.has(t.externalRef) && rate !== null) totalFees += t.fees * rate;
    counted.add(t.externalRef);
    if (refs.has(t.externalRef)) {
      report.duplicateRefs.push(t.externalRef);
      continue;
    }
    refs.add(t.externalRef);
    report.newTrades.push(resolved);
    if (rate === null) {
      report.missingFxTrades.push(t.externalRef);
      continue;
    }
    replay.push({
      ...t,
      id: t.externalRef,
      createdAtMs: Number.MAX_SAFE_INTEGER - input.parsed.trades.length + replay.length,
      fxToBase: rate,
    });
  }
  return { replay, totalFees };
}
const DISCREPANCY_LABELS: Record<"position" | "cash" | "fee", string> = {
  cash: "期末现金",
  position: "期末持仓",
  fee: "总手续费",
};

function compare(
  report: Report,
  kind: "position" | "cash" | "fee",
  expected: number,
  actual: number,
  ticker?: string,
) {
  const tolerance = kind === "position" ? 1e-4 : 0.05;
  const mismatch =
    !Number.isFinite(expected) ||
    !Number.isFinite(actual) ||
    Math.abs(expected - actual) > tolerance + 1e-12;
  if (mismatch)
    report.discrepancies.push({
      kind,
      expected,
      actual,
      ticker,
      message: `${ticker ?? DISCREPANCY_LABELS[kind]}不一致：报表 ${expected}，重放 ${actual}`,
    });
}
function positions(rows: ReadonlyArray<{ ticker: string; shares: number }>) {
  const out = new Map<string, number>();
  for (const row of rows) {
    const t = normalizeCanonicalTicker(row.ticker);
    out.set(t, (out.get(t) ?? 0) + row.shares);
  }
  return out;
}
function comparePositions(
  report: Report,
  expected: Map<string, number>,
  actual: Map<string, number>,
) {
  for (const t of new Set([...actual.keys(), ...expected.keys()]))
    compare(report, "position", expected.get(t) ?? 0, actual.get(t) ?? 0, t);
}
export function reconcileIbkrImport(input: Input): Report {
  const report: Report = {
    reconciled: false,
    replayOk: false,
    newTrades: [],
    duplicateRefs: [],
    missingFxTrades: [],
    discrepancies: [],
  };
  const { replay, totalFees } = resolveTrades(input, report);
  const result = replayLedgerTransactions({
    ...input,
    transactions: [...input.existingTransactions, ...replay],
  });
  report.replayOk = result.ok;
  if (!result.ok) report.discrepancies.push({ kind: "replay", message: result.message });
  for (const ref of report.missingFxTrades)
    report.discrepancies.push({ kind: "fx", message: `缺少成交日汇率：${ref}` });
  const expectedCash = input.expectedEndingCash ?? input.parsed.reportedEndingCash;
  const expectedPositions = input.expectedPositions ?? input.parsed.reportedPositions;
  if (expectedCash === null && expectedPositions === null)
    report.discrepancies.push({
      kind: "missing_benchmark",
      message: "报表缺少期末现金与持仓对账基准，无法标记为已对账。",
    });
  checkCashCurrency(input, report);
  if (result.ok && expectedCash !== null) compare(report, "cash", expectedCash, result.cashBalance);
  if (result.ok && expectedPositions)
    comparePositions(
      report,
      positions(expectedPositions),
      positions(result.openLots.map((l) => ({ ticker: l.ticker, shares: l.remainingQty }))),
    );
  if (input.parsed.reportedTotalFees !== null && report.missingFxTrades.length === 0)
    compare(report, "fee", input.parsed.reportedTotalFees, totalFees);
  report.reconciled = report.discrepancies.length === 0;
  return report;
}

function checkCashCurrency(input: Input, report: Report) {
  const currency = input.parsed.reportedCashCurrency;
  if (
    currency &&
    currency !== "BASE_SUMMARY" &&
    currency !== input.baseCurrency &&
    input.expectedEndingCash === undefined
  )
    report.discrepancies.push({
      kind: "cash",
      message: "现金报表币种与账户基础币种不一致。",
    });
}

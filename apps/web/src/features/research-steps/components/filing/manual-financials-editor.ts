import {
  type ReportingCurrency,
  ReportingCurrencySchema,
  type SecSnapshot,
  type UpsertManualSecSnapshotInput,
  UpsertManualSecSnapshotSchema,
} from "@kanon/core";
import { numberFieldValue } from "../../../../shared/lib/input-values";
import {
  createDefaultManualRows,
  type DraftField,
  type ManualRowDraft,
  manualFields,
  parseManualRowToNativeAnnual,
  toManualRowDraft,
} from "./manual-financials-helpers";

type Snapshot = Pick<SecSnapshot, "annuals" | "reportingCurrency" | "adrRatio" | "fxToUsd">;
type Entry = {
  currency: ReportingCurrency;
  fxToUsd: string;
  adrRatio: string;
  rows: ManualRowDraft[];
};
interface Editor {
  active: Entry;
  saved: Map<ReportingCurrency, Entry>;
  blank: ManualRowDraft[];
}

export function createFinancialDraft(
  snapshot: Snapshot | null,
  fyEndMonth: number,
  now = new Date(),
): Editor {
  const parsed = ReportingCurrencySchema.safeParse(snapshot?.reportingCurrency ?? "USD");
  const currency = parsed.success ? parsed.data : "USD";
  const blank = createDefaultManualRows(fyEndMonth, now);
  const rows =
    parsed.success && snapshot?.annuals.length
      ? snapshot.annuals.map((row, i) => toManualRowDraft(row, i, currency, snapshot.adrRatio))
      : blank.map((row) => ({ ...row }));
  return {
    active: {
      currency,
      fxToUsd: currency === "USD" ? "1" : String(snapshot?.fxToUsd ?? ""),
      adrRatio: String(snapshot?.adrRatio ?? 1),
      rows,
    },
    saved: new Map(),
    blank,
  };
}

export function selectReportingCurrency(editor: Editor, currency: ReportingCurrency): Editor {
  if (editor.active.currency === currency) return editor;
  const saved = new Map(editor.saved);
  saved.set(editor.active.currency, editor.active);
  const active = saved.get(currency) ?? {
    currency,
    fxToUsd: currency === "USD" ? "1" : "",
    adrRatio: "1",
    rows: editor.blank.map((row) => ({ ...row })),
  };
  return { ...editor, active, saved };
}

const fieldLabels: Record<DraftField, string> = {
  revenueB: "营收",
  netIncomeB: "净利润",
  fcfB: "自由现金流",
  eps: "EPS",
  dilutedSharesM: "稀释股本",
  grossMarginPct: "毛利率",
};

function invalidRow(row: ManualRowDraft, annual: ReturnType<typeof parseManualRowToNativeAnnual>) {
  const missing = row.missingNative?.filter((k) => !row[k].trim());
  if (missing?.length)
    return `${row.fiscalYear} 请补录原币或原股本数据（${missing.map((k) => fieldLabels[k]).join("、")}）`;
  for (const key of Object.keys(manualFields) as DraftField[]) {
    if (!row[key].trim() || annual?.[manualFields[key]] != null) continue;
    if (!row.fiscalYear.trim()) return "请为已填写数据补充财年";
    if (key === "grossMarginPct") return `${row.fiscalYear} 毛利率须为不高于 100 的数值`;
    if (key === "dilutedSharesM") return `${row.fiscalYear} 股本应大于 0`;
    return `请核对 ${row.fiscalYear} 的${fieldLabels[key]}数值`;
  }
  return null;
}

type Result = { error: string | null; input: UpsertManualSecSnapshotInput | null };
export function validateFinancialDraft(entry: Entry, entityName: string): Result {
  const fxToUsd = numberFieldValue(entry.fxToUsd);
  const adrRatio = numberFieldValue(entry.adrRatio);
  if (!(fxToUsd > 0 && fxToUsd <= 100))
    return { error: "请填写每单位报表币种兑美元的汇率（大于 0，至多 100）", input: null };
  if (!(adrRatio > 0 && adrRatio <= 100))
    return { error: "每份 ADR 对应的普通股股数应大于 0，至多 100", input: null };
  const annuals = [];
  for (const row of entry.rows) {
    const annual = parseManualRowToNativeAnnual(row);
    const error = invalidRow(row, annual);
    if (error) return { error, input: null };
    if (annual) annuals.push(annual);
  }
  if (!annuals.length) return { error: "请至少填写一个财年的数据", input: null };
  const result = UpsertManualSecSnapshotSchema.safeParse({
    entityName,
    reportingCurrency: entry.currency,
    valueBasis: "native",
    fxToUsd,
    adrRatio,
    annuals,
  });
  if (!result.success)
    return {
      error: result.error.issues.find((i) => i.code === "custom")?.message ?? "请核对财年与金额",
      input: null,
    };
  return { error: null, input: result.data };
}

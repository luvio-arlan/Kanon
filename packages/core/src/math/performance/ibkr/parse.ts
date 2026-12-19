import { IbkrParsedTxSchema } from "../../../contracts/analytics/ibkr-contracts";
import { normalizeCanonicalTicker } from "../../../schemas/research";
import { FlexReportError } from "./flex-report-error";
import { csvRows, type Fields, xmlRows } from "./rows";

type Trade = ReturnType<typeof IbkrParsedTxSchema.parse>;
function number(value: string | undefined) {
  const text = value?.trim() ?? "";
  const accounting = text.startsWith("(") && text.endsWith(")");
  const decimal = accounting ? `-${text.slice(1, -1)}` : text;
  if (!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/.test(decimal))
    throw new FlexReportError("Flex 报告中有缺失或无效的数字。");
  const parsed = Number(decimal);
  if (!Number.isFinite(parsed)) throw new FlexReportError("Flex 报告中有缺失或无效的数字。");
  return parsed;
}
function date(value: string) {
  const match = /^(\d{4})([-/]?)(\d{2})\2(\d{2})(?:(?:[;, ]+|T)\d{2}:?\d{2}:?\d{2})?$/.exec(
    value.trim(),
  );
  if (!match) throw new FlexReportError("Flex 报告中的交易日期格式无效。");
  return `${match[1]}-${match[3]}-${match[4]}`;
}
function execution(f: Fields) {
  const side = f.buysell?.toUpperCase();
  const action = ({ BUY: "buy", BOT: "buy", SELL: "sell", SLD: "sell" } as const)[side as "BUY"];
  if (!action) throw new FlexReportError("Flex 报告中有不支持的买卖方向。");
  return {
    action,
    ticker: f.symbol,
    quantity: Math.abs(number(f.quantity)),
    price: number(f.tradeprice || f.price),
  };
}
const FLOW_CASH_TAGS = ["withholding tax", "broker interest", "other fees"] as const;

function cashFlow(amount: number) {
  return {
    action: amount > 0 ? ("deposit" as const) : ("withdraw" as const),
    ticker: "CASH",
    quantity: Math.abs(amount),
    price: 1,
  };
}

function cash(f: Fields) {
  const amount = number(f.amount);
  const type = f.type?.toLowerCase() ?? "";
  if (Math.abs(amount) <= 1e-12) return null;
  if (type === "deposits/withdrawals" || FLOW_CASH_TAGS.some((tag) => type.includes(tag))) {
    return cashFlow(amount);
  }
  if (type === "dividends" || type === "payment in lieu of dividends") {
    return amount > 0
      ? { action: "dividend" as const, ticker: f.symbol || "CASH", quantity: amount, price: 1 }
      : cashFlow(amount);
  }
  throw new FlexReportError(`不支持的 IBKR 现金流水类型：${f.type}`);
}
function reference(f: Fields, tuple: string, ordinals: Map<string, number>) {
  if (f.ibexecid) return `ibkr:exec:${f.ibexecid}`;
  if (f.tradeid) return `ibkr:trade:${f.tradeid}`;
  if (f.transactionid) return `ibkr:cash:${f.transactionid}`;
  let hash = 0xcbf29ce484222325n;
  for (const byte of new TextEncoder().encode(tuple))
    hash = BigInt.asUintN(64, (hash ^ BigInt(byte)) * 0x100000001b3n);
  const hex = hash.toString(16).padStart(16, "0");
  const ordinal = ordinals.get(hex) ?? 0;
  ordinals.set(hex, ordinal + 1);
  return `ibkr:row:${hex}:${ordinal}`;
}
function trade(f: Fields, isCash: boolean, ordinals: Map<string, number>) {
  const values = isCash ? cash(f) : execution(f);
  if (!values) return null;
  const row = {
    ...values,
    ticker: normalizeCanonicalTicker(values.ticker ?? ""),
    tradeDate: date(f.tradedate || f.datetime || f.date || f.reportdate || ""),
    fees: Math.abs(number(f.ibcommission || f.commission || "0")),
    tradeCurrency: (f.currencyprimary || f.currency)?.toUpperCase(),
    fxToBase: f.fxratetobase ? number(f.fxratetobase) : null,
  };
  return IbkrParsedTxSchema.parse({
    ...row,
    externalRef: reference(f, JSON.stringify(row), ordinals),
  });
}
function classify(section: string, f: Fields) {
  if (section) return section;
  if (f.buysell) return "TRNT";
  if (f.type && f.amount) return "CTRN";
  if (f.position) return "POST";
  if (f.endingcash || f.totalfees) return "CRPT";
  return "";
}
export function parseIbkrFlexReport(raw: string, format: "auto" | "xml" | "csv" = "auto") {
  const text = raw.trim();
  const rows = reportRows(text, format);
  return collectRows(rows);
}
function appendParsedRow(
  acc: {
    trades: Trade[];
    ordinals: Map<string, number>;
    positions: Array<{ ticker: string; shares: number }>;
    reports: Fields[];
  },
  section: string,
  f: Fields,
) {
  const kind = classify(section, f);
  if (kind === "TRNT" || kind === "CTRN") {
    const parsedTrade = trade(f, kind === "CTRN", acc.ordinals);
    if (parsedTrade) acc.trades.push(parsedTrade);
  }
  if (hasPosition(kind, section, f)) {
    acc.positions.push({
      ticker: normalizeCanonicalTicker(f.symbol ?? ""),
      shares: number(f.position),
    });
  }
  if (hasCashReport(kind, section, f)) acc.reports.push(f);
}

const MAX_FLEX_ROWS = 10_000;

function collectRows(rows: Iterable<{ section: string; fields: Fields }>) {
  const acc = {
    trades: [] as Trade[],
    ordinals: new Map<string, number>(),
    positions: [] as Array<{ ticker: string; shares: number }>,
    reports: [] as Fields[],
  };
  let rowCount = 0;
  for (const { section, fields } of rows) {
    rowCount += 1;
    if (rowCount > MAX_FLEX_ROWS) {
      throw new FlexReportError(`Flex 报告超过 ${MAX_FLEX_ROWS} 行上限。`);
    }
    appendParsedRow(acc, section, fields);
  }
  if (!acc.trades.length && !acc.positions.length && !acc.reports.length)
    throw new FlexReportError("Flex 报告中没有可导入的交易、持仓或现金行。");
  return {
    trades: acc.trades,
    reportedPositions: acc.positions.length ? acc.positions : null,
    ...cashReport(acc.reports),
  };
}
function cashReport(reports: Fields[]) {
  const summary =
    reports.find((f) => (f.currencyprimary || f.currency) === "BASE_SUMMARY") ??
    (reports.length === 1 ? reports[0] : undefined);
  const fees = summary?.totalfees || summary?.commissions;
  return {
    reportedEndingCash: summary?.endingcash ? number(summary.endingcash) : null,
    reportedCashCurrency: summary?.currencyprimary || summary?.currency,
    reportedTotalFees: fees ? Math.abs(number(fees)) : null,
  };
}

function reportRows(text: string, format: string) {
  return format === "xml" || (format === "auto" && text.startsWith("<"))
    ? xmlRows(text)
    : csvRows(text);
}

function hasPosition(kind: string, section: string, f: Fields) {
  return kind === "POST" || (!section && Boolean(f.position));
}
function hasCashReport(kind: string, section: string, f: Fields) {
  return kind === "CRPT" || (!section && Boolean(f.endingcash || f.totalfees));
}

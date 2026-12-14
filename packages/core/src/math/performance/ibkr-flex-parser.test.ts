import { expect, it } from "vitest";
import { IbkrImportRequestSchema } from "../../contracts/analytics/ibkr-contracts";
import { parseIbkrFlexReport, reconcileIbkrImport } from "./ibkr-flex-parser";

const csv =
  '"HEADER","TRNT","Symbol","TradeDate","Buy/Sell","Quantity","TradePrice","Currency"\n"DATA","TRNT","ABC","20250102;120000","BOT","-2","10","HKD"';
it("preserves identical executions across XML and section CSV", () => {
  const raw = `${csv}\n${csv.split("\n")[1]}`;
  const parsed = parseIbkrFlexReport(raw);
  const xml =
    "<FlexStatements>" +
    '<Trade symbol="A&#66;C" tradeDate="2025-01-02" buySell="BUY" quantity="2" price="10" currency="HKD"/>'.repeat(
      2,
    ) +
    "</FlexStatements>";
  expect(parsed).toEqual(parseIbkrFlexReport(xml));
  expect(parsed.trades.map((t) => t.externalRef)).toEqual([
    expect.stringMatching(/^ibkr:row:[0-9a-f]{16}:0$/),
    expect.stringMatching(/:1$/),
  ]);
  const report = reconcileIbkrImport({
    parsed,
    existingTransactions: [],
    existingExternalRefs: parsed.trades.slice(0, 1).map((t) => t.externalRef),
    splitsByTicker: new Map(),
    baseCurrency: "USD",
    fxRatesByCurrency: new Map(),
    asOfDate: "2025-01-03",
  });
  expect(report.reconciled).toBe(false);
  expect(report.duplicateRefs).toHaveLength(1);
  expect(report.missingFxTrades).toHaveLength(1);
  expect(report.discrepancies.map((d) => d.kind)).toEqual(["fx", "missing_benchmark"]);
});

it("checks report cash, open positions and commissions using trade-date FX", () => {
  const parsed = parseIbkrFlexReport(`<FlexQueryResponse><FlexStatements><FlexStatement>
 <CashTransaction type="Deposits/Withdrawals" amount="100" dateTime="20250102" currency="USD" transactionID="1"/>
 <Trade symbol="ABC" tradeDate="2025-01-03, 12:34:56" buySell="BUY" quantity="2" tradePrice="10" ibCommission="-1" currency="EUR" ibExecID="E&amp;1" tradeID="T"/>
 <OpenPosition symbol="ABC" position="2"/><CashReportCurrency currency="BASE_SUMMARY" endingCash="73.75" commissions="-1.25"/>
 </FlexStatement></FlexStatements></FlexQueryResponse>`);
  const input = {
    parsed,
    existingTransactions: [],
    existingExternalRefs: [],
    splitsByTicker: new Map(),
    baseCurrency: "USD",
    fxRatesByCurrency: new Map([["EUR", [{ rateDate: "2025-01-02", usdPerUnit: 1.25 }]]]),
    asOfDate: "2025-01-03",
  };
  const report = reconcileIbkrImport(input);
  expect(report).toMatchObject({
    reconciled: true,
    discrepancies: [],
    newTrades: [
      { externalRef: "ibkr:cash:1" },
      { externalRef: "ibkr:exec:E&1", fxSource: "ecb_reference", fees: 1 },
    ],
  });
  expect(
    reconcileIbkrImport({
      ...input,
      expectedEndingCash: 73.81,
      expectedPositions: [],
    }).discrepancies.map((d) => d.kind),
  ).toEqual(["cash", "position"]);
});

it("handles CurrencyPrimary=BASE_SUMMARY, zero-amount cash rows, withholding tax and broker interest", () => {
  const parsed = parseIbkrFlexReport(`<FlexQueryResponse><FlexStatements><FlexStatement>
    <CashTransaction type="Deposits/Withdrawals" amount="1000" dateTime="20250102" currency="USD" transactionID="C1"/>
    <CashTransaction type="Deposits/Withdrawals" amount="0" dateTime="20250102" currency="USD" transactionID="C0"/>
    <CashTransaction type="Dividends" symbol="NVDA" amount="20" dateTime="20250103" currency="USD" transactionID="C2"/>
    <CashTransaction type="Withholding Tax" symbol="NVDA" amount="-3" dateTime="20250103" currency="USD" transactionID="C3"/>
    <CashTransaction type="Broker Interest Received" amount="2" dateTime="20250104" currency="USD" transactionID="C4"/>
    <CashReportCurrency CurrencyPrimary="EUR" endingCash="0"/>
    <CashReportCurrency CurrencyPrimary="BASE_SUMMARY" endingCash="1019"/>
  </FlexStatement></FlexStatements></FlexQueryResponse>`);
  expect(parsed.trades).toHaveLength(4);
  expect(parsed.reportedEndingCash).toBe(1019);
  const report = reconcileIbkrImport({
    parsed,
    existingTransactions: [],
    existingExternalRefs: [],
    splitsByTicker: new Map(),
    baseCurrency: "USD",
    fxRatesByCurrency: new Map(),
    asOfDate: "2025-01-05",
  });
  expect(report.reconciled).toBe(true);
  expect(report.discrepancies).toEqual([]);
});

it.each([",", ";", "\t"])("preserves execution identity with delimiter %j", (separator) => {
  const raw = [
    ['"Symbol"', "TradeDate", "Buy/Sell", "Quantity", "TradePrice", "Currency", "Description"],
    ["ABC", '"2025/01/02;120000"', "BUY", "2", "10", "HKD", '"A; B, C\t""quoted"""'],
  ]
    .map((row) => row.join(separator))
    .join("\r\n");
  expect(parseIbkrFlexReport(`﻿${raw}`)).toEqual(parseIbkrFlexReport(csv));
});

it("ignores Flex CSV file and statement envelopes around scoped data", () => {
  const raw = `BOF\nBOS,TRNT,Account\n${csv}\nEOS,TRNT,1\nEOF,1`;
  expect(parseIbkrFlexReport(raw)).toEqual(parseIbkrFlexReport(csv));
});

it("parses accounting withdrawals without guessing ambiguous separators, dates or shifted columns", () => {
  const header = "Type;Amount;Currency;DateTime\nDeposits/Withdrawals;";
  const raw = `${header}(42.50);USD;2025-01-02T12:00:00`;
  expect(parseIbkrFlexReport(raw).trades[0]).toMatchObject({ action: "withdraw", quantity: 42.5 });
  for (const invalid of ["0x10", "1,234", "(-5)", "1;234"]) {
    expect(() => parseIbkrFlexReport(raw.replace("(42.50)", invalid))).toThrow();
  }
  expect(() => parseIbkrFlexReport(raw.replace("2025-01-02", "01/02/2025"))).toThrow();
});

it("bounds reverse_batch note length and trims whitespace", () => {
  expect(
    IbkrImportRequestSchema.safeParse({
      op: "reverse_batch",
      accountId: "acct-1",
      importBatchId: "ibkr_batch_1",
      note: "x".repeat(501),
    }).success,
  ).toBe(false);
  expect(
    IbkrImportRequestSchema.parse({
      op: "reverse_batch",
      accountId: "acct-1",
      importBatchId: "ibkr_batch_1",
      note: "  reversing mismatched batch  ",
    }),
  ).toMatchObject({ note: "reversing mismatched batch" });
});

it("rejects XML NUL entities, huge numeric overflows, and excessive row counts", () => {
  expect(() =>
    parseIbkrFlexReport(
      '<FlexStatements><Trade symbol="NVDA" tradeDate="2025-01-02" buySell="BUY" quantity="1" price="10" currency="USD" ibExecID="a&#0;b"/></FlexStatements>',
    ),
  ).toThrow(/Invalid XML entity/);
  expect(() =>
    parseIbkrFlexReport(
      '<FlexStatements><CashTransaction type="Deposits/Withdrawals" amount="1e200" dateTime="20250102" currency="USD" transactionID="1"/></FlexStatements>',
    ),
  ).toThrow();
  const row =
    '<Trade symbol="NVDA" tradeDate="2025-01-02" buySell="BUY" quantity="1" price="10" currency="USD"/>';
  expect(() =>
    parseIbkrFlexReport(`<FlexStatements>${row.repeat(10_005)}</FlexStatements>`),
  ).toThrow(/exceeds maximum/);
});

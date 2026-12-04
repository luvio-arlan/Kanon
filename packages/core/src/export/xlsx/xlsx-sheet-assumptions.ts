import type { LiveModelReadyResult } from "../../math/dcf/live-model-engine";
import { type Cell, formula, sheet } from "./xlsx-xml";

export interface WorkbookInput {
  ticker: string;
  companyName: string;
  sectorTag: string;
  model: LiveModelReadyResult;
}
const driverKeys = [
  "highGrowthYears",
  "fadeYears",
  "initialRevenueGrowthPct",
  "terminalGrowthPct",
  "initialEbitMarginPct",
  "terminalEbitMarginPct",
  "effectiveTaxRatePct",
  "salesToCapitalRatio",
  "terminalRonicPct",
  "waccPct",
  "midYearConvention",
  "capRonicPct",
  "exitMultiple",
] as const;
const units = ["years", "years", "%", "%", "%", "%", "%", "x", "%", "%", "1=yes", "%", "x"];

function sharedRows({ drivers }: LiveModelReadyResult): Cell[][] {
  return driverKeys.map((key, i) => {
    const meta = drivers.assumptionMeta[key];
    const value = drivers[key] ?? formula("B26", drivers.initialEbitMarginPct);
    return [
      key,
      typeof value === "boolean" ? Number(value) : value,
      units[i] ?? "",
      meta?.owner ?? "",
      meta?.note ?? "",
      meta?.updatedAt ?? "",
    ];
  });
}

function linkedScenario(key: "bear" | "base" | "bull", values: number[], explicit: boolean) {
  if (key === "base") return values.map((v, i) => formula(`B${i === 4 ? 31 : 24 + i}`, v));
  if (explicit) return values;
  const sign = key === "bear" ? "-" : "+";
  const waccShift = key === "bear" ? "+0.5" : "-0.5";
  const expressions = [
    `MAX(-40,MIN(100,B24${sign}4))`,
    "B25",
    `MAX(-40,MIN(85,B26${sign}3))`,
    `MAX(-40,MIN(85,B27${sign}3))`,
    `MAX(2,B25+0.61,MIN(30,B31${waccShift}))`,
  ];
  return expressions.map((expr, i) => formula(expr, values[i] ?? 0));
}

function scenarioRows({ scenarios, drivers }: LiveModelReadyResult): Cell[][] {
  return (["bear", "base", "bull"] as const).map((key) => {
    const d = scenarios[key].drivers;
    const values = [
      d.initialRevenueGrowthPct,
      d.terminalGrowthPct,
      d.initialEbitMarginPct,
      d.terminalEbitMarginPct,
      d.waccPct,
    ];
    const cells = linkedScenario(key, values, drivers.scenarios !== undefined);
    return [key, d.probability, ...cells, d.owner, d.note, d.updatedAt];
  });
}

export function assumptionsSheet({ ticker, companyName, sectorTag, model }: WorkbookInput) {
  const { base } = model;
  const probability = Object.values(model.scenarios).reduce((n, s) => n + s.probability, 0);
  return sheet([
    ["Assumptions & Base"],
    ["Ticker", ticker],
    ["Company", companyName],
    ["Sector", sectorTag],
    ["Formula version", model.formulaVersion],
    ["Currency", model.currency],
    ["Price as of", model.priceAsOf],
    ["Current price", model.currentPrice],
    ["Horizon (years)", model.horizonYears],
    [],
    ["Confirmed SEC base"],
    ["Fiscal year", base.fiscalYear],
    ["Period end", base.periodEndDate ?? ""],
    ["Revenue (B)", base.revB],
    ["Cash (B)", base.cashB],
    ["Debt (B)", base.debtB],
    ["Net debt (B)", formula("B16-B15", base.debtB - base.cashB)],
    ["Diluted shares (M)", base.sharesM],
    [],
    [],
    ["Driver", "Value", "Unit", "Owner", "Note", "Updated At"],
    ...sharedRows(model),
    [
      "Scenario",
      "Probability",
      "Initial growth %",
      "Terminal growth %",
      "Initial EBIT %",
      "Terminal EBIT %",
      "WACC %",
      "Owner",
      "Note",
      "Updated At",
    ],
    ...scenarioRows(model),
    ["Probability Sum", formula("SUM(B36:B38)", probability)],
  ]);
}

import type { FcffProjectionYear } from "../../math/dcf/fcff-dcf";
import type { LiveModelReadyResult } from "../../math/dcf/live-model-engine";
import { type Cell, column, formula as f, sheet } from "./xlsx-xml";

type Key = keyof LiveModelReadyResult["scenarios"];
export const blocks = { base: 1, bear: 24, bull: 47 };
const assumptionRows = { bear: 36, base: 37, bull: 38 };
const a = (ref: string) => `'Assumptions & Base'!${ref}`;

function yearCells(y: FcffProjectionYear, key: Key) {
  const start = blocks[key],
    scenario = assumptionRows[key];
  const c = (row: number) => `${column(y.year + 1)}${start + row}`;
  const previous = `${column(y.year)}${start + 3}`;
  const s = (col: string) => a(`$${col}$${scenario}`);
  const high = a("$B$22"),
    fade = a("$B$23");
  return [
    f(
      `IF(${y.year}<=${high},${s("C")},${s("C")}+(${s("D")}-${s("C")})*MIN(1,(${y.year}-${high})/MAX(1,${fade})))`,
      y.revenueGrowthPct,
    ),
    f(`${previous}*(1+${c(2)}/100)`, y.revenueB),
    f(`${s("E")}+(${s("F")}-${s("E")})*MIN(1,${y.year}/MAX(1,${high}+${fade}))`, y.ebitMarginPct),
    f(`${c(3)}*${c(4)}/100`, y.ebitB),
    f(`${c(5)}*(1-${a("$B$28")}/100)`, y.nopatB),
    f(`MAX(0,(${c(3)}-${previous})/MAX(0.25,${a("$B$29")}))`, y.reinvestmentB),
    f(`${c(6)}-${c(7)}`, y.fcffB),
    f(`1/(1+${s("G")}/100)^(${y.year}-${a("$B$32")}/2)`, y.discountFactor),
    f(`${c(8)}*${c(9)}`, y.pvFcffB),
  ];
}
const labels = [
  "Revenue Growth (%)",
  "Revenue (B)",
  "EBIT Margin (%)",
  "EBIT (B)",
  "NOPAT (B)",
  "Reinvestment (B)",
  "FCFF (B)",
  "Discount Factor",
  "PV of FCFF (B)",
];

function terminalRevenueFor(m: LiveModelReadyResult, key: Key) {
  const { dcf, drivers: d } = m.scenarios[key];
  return (
    dcf.schedule.reduce(
      (rev, y) => {
        const fade =
          Math.max(0, y.year - m.drivers.highGrowthYears) / Math.max(1, m.drivers.fadeYears);
        return (
          rev *
          (1 +
            (d.initialRevenueGrowthPct + (d.terminalGrowthPct - d.initialRevenueGrowthPct) * fade) /
              100)
        );
      },
      Math.max(0.01, m.base.revB),
    ) *
    (1 + d.terminalGrowthPct / 100)
  );
}

function totals(m: LiveModelReadyResult, key: Key): Cell[][] {
  const { dcf, drivers: d } = m.scenarios[key];
  const r = blocks[key],
    last = column(dcf.schedule.length + 1),
    scenario = assumptionRows[key];
  const g = a(`D${scenario}`),
    margin = a(`F${scenario}`),
    wacc = a(`G${scenario}`);
  const terminalRevenue = terminalRevenueFor(m, key);
  const rate = Math.min(0.95, Math.max(0, d.terminalGrowthPct / m.drivers.terminalRonicPct));
  const b = (offset: number) => `B${r + offset}`;
  return [
    ["PV Explicit FCFF", f(`SUM(C${r + 10}:${last}${r + 10})`, dcf.pvExplicitFcffB)],
    ["Terminal Revenue", f(`${last}${r + 3}*(1+${g}/100)`, terminalRevenue)],
    ["Terminal NOPAT", f(`${b(12)}*${margin}/100*(1-${a("B28")}/100)`, dcf.terminalNopatB)],
    ["Terminal Reinvestment Rate", f(`MIN(0.95,MAX(0,${g}/MAX(1,${a("B30")})))`, rate)],
    [
      "Terminal FCFF",
      f(
        `${b(13)}*(1-${b(14)})`,
        ((terminalRevenue * d.terminalEbitMarginPct) / 100) *
          (1 - m.drivers.effectiveTaxRatePct / 100) *
          (1 - rate),
      ),
    ],
    ["Terminal Value", f(`IF(${wacc}>${g},${b(15)}/((${wacc}-${g})/100),0)`, dcf.terminalValueB)],
    [
      "PV of Terminal Value",
      f(
        `${b(16)}/((1+${wacc}/100)^MAX(0.5,${a("$B$22")}+${a("$B$23")}-${a("$B$32")}/2))`,
        dcf.pvTerminalValueB,
      ),
    ],
    ["Enterprise Value", f(`MAX(0,${b(11)}+${b(17)})`, dcf.enterpriseValueB)],
    ["Equity Value", f(`MAX(0,${b(18)}-${a("B17")})`, dcf.equityValueB)],
    [
      "Fair Value Per Share",
      f(`ROUND(${b(19)}*1000/MAX(0.001,${a("B18")}),2)`, dcf.fairValuePerShare),
    ],
  ];
}

function projectionBlock(m: LiveModelReadyResult, key: Key): Cell[][] {
  const years = m.scenarios[key].dcf.schedule;
  const columns = years.map((y) => yearCells(y, key));
  const metrics = labels.map((label, i) => [
    label,
    i === 1 ? f(`MAX(0.01,${a("$B$14")})`, Math.max(0.01, m.base.revB)) : "",
    ...columns.map((c) => c[i] ?? ""),
  ]);
  return [
    [key],
    ["Year", "Base (Y0)", ...years.map((y) => `Y${y.year}`)],
    ...metrics,
    ...totals(m, key),
    [],
    [],
  ];
}
export function projectionSheet(m: LiveModelReadyResult) {
  return sheet((["base", "bear", "bull"] as const).flatMap((key) => projectionBlock(m, key)));
}

import type { LiveModelReadyResult } from "../../math/dcf/live-model-engine";
import { blocks } from "./xlsx-sheet-projection";
import { type Cell, formula as f, sheet } from "./xlsx-xml";

const keys = ["bear", "base", "bull"] as const;
const a = (ref: string) => `'Assumptions & Base'!${ref}`;
function bridge(m: LiveModelReadyResult): Cell[][] {
  const rows = keys.map((key) => {
    const { dcf, netDebtB } = m.scenarios[key];
    const p = (i: number) => `'FCFF Projection'!B${blocks[key] + i}`;
    return [
      f(p(11), dcf.pvExplicitFcffB),
      f(p(17), dcf.pvTerminalValueB),
      f(p(18), dcf.enterpriseValueB),
      f(a("B15"), m.base.cashB),
      f(a("B16"), m.base.debtB),
      f(a("B17"), netDebtB),
      f(p(19), dcf.equityValueB),
      f(a("B18"), m.base.sharesM),
      f(p(20), dcf.fairValuePerShare),
    ];
  });
  return [
    "PV Explicit FCFF",
    "PV Terminal Value",
    "Enterprise Value",
    "Cash",
    "Debt",
    "Net Debt",
    "Equity Value",
    "Diluted shares (M)",
    "Fair Value / Share",
  ].map((label, i) => [label, ...rows.map((c) => c[i] ?? "")]);
}
export function scenariosSheet(m: LiveModelReadyResult) {
  const price = a("$B$8"),
    years = a("$B$9");
  const summary = keys.map((key, i) => {
    const s = m.scenarios[key],
      r = i + 20;
    return [
      key,
      f(a(`B${36 + i}`), s.probability),
      f(`${String.fromCharCode(66 + i)}12`, s.fairValuePerShare),
      f(`B${r}*C${r}`, s.probability * s.fairValuePerShare),
      f(`ROUND((C${r}/${price}-1)*100,2)`, s.upsidePct),
      f(`ROUND(((C${r}/${price})^(1/${years})-1)*100,2)`, s.cagrPct),
    ];
  });
  return sheet([
    ["EV-to-Equity Valuation Bridge"],
    [],
    ["Metric", ...keys],
    ...bridge(m),
    [],
    [],
    [],
    [],
    [],
    ["Probability-Weighted Scenario Summary"],
    [
      "Scenario",
      "Probability",
      "Fair Value / Share",
      "Weighted Contribution",
      "Upside (%)",
      "Implied CAGR (%)",
    ],
    ...summary,
    ["Weighted Target", f("ROUND(SUM(D20:D22),2)", m.weightedTargetPrice)],
    ["Weighted Upside (%)", f(`ROUND((B23/${price}-1)*100,2)`, m.weightedUpsidePct)],
    [
      "Risk/Reward (0 when Floor=1 or Upside<=0)",
      f(
        `IF(C21<=${price},0,IF(C20>=${price},0,ROUND((C21-${price})/(${price}-C20),2)))`,
        m.riskRewardRatio ?? 0,
      ),
    ],
    ["Asymmetric Floor", f(`IF(C20>=${price},1,0)`, Number(m.isAsymmetricFloor))],
  ]);
}

import {
  type BacktestStrategy,
  type BacktestStrategyKind,
  strategyIssue,
} from "../../contracts/lab";
import { roundTo } from "../valuation-scenarios";

export interface SensitivityAxis {
  key: string;
  values: number[];
}

type AxisRule = { key: string; spread: (center: number) => number[] };

const clampAll = (xs: number[], min: number, max: number, decimals: number) =>
  [...new Set(xs.map((x) => roundTo(Math.min(max, Math.max(min, x)), decimals)))].sort(
    (a, b) => a - b,
  );

/** center ± 2 steps, clamped to the schema range and de-duplicated. */
const additive =
  (step: number, min: number, max: number, decimals = 1) =>
  (c: number) =>
    clampAll(
      [-2, -1, 0, 1, 2].map((k) => c + k * step),
      min,
      max,
      decimals,
    );

/** center × {0.5, 0.75, 1, 1.25, 1.5}, clamped and de-duplicated. */
const scaled =
  (min: number, max: number, decimals = 1) =>
  (c: number) =>
    clampAll(
      [0.5, 0.75, 1, 1.25, 1.5].map((f) => c * f),
      min,
      max,
      decimals,
    );

const EVERY_DAYS: AxisRule = { key: "everyDays", spread: scaled(1, 252, 0) };

/** The two parameters each strategy is most sensitive to; the 5×5 grid counts as 25 trials. */
const AXES: Record<BacktestStrategyKind, readonly [AxisRule, AxisRule]> = {
  dca: [EVERY_DAYS, { key: "initialInvestPct", spread: additive(25, 0, 100) }],
  value_averaging: [EVERY_DAYS, { key: "targetGrowthPct", spread: additive(2.5, -50, 100) }],
  periodic_rebalance: [EVERY_DAYS, { key: "targetWeightPct", spread: additive(10, 0, 100) }],
  valuation_band: [
    { key: "cheap", spread: scaled(-100, 500) },
    { key: "rich", spread: scaled(-100, 500) },
  ],
  thesis_rule: [
    { key: "buyHurdlePct", spread: additive(5, -50, 100) },
    { key: "exitPe", spread: scaled(1, 200) },
  ],
};

function numericParam(strategy: BacktestStrategy, key: string): number {
  const v: unknown = Reflect.get(strategy, key);
  return typeof v === "number" ? v : 0;
}

export interface SensitivityGrid {
  rows: SensitivityAxis;
  cols: SensitivityAxis;
  /** cells[r][c] is the strategy variant, or null when the combination is not runnable. */
  cells: (BacktestStrategy | null)[][];
}

export function buildSensitivityGrid(strategy: BacktestStrategy): SensitivityGrid {
  const [rowRule, colRule] = AXES[strategy.kind];
  const rows = { key: rowRule.key, values: rowRule.spread(numericParam(strategy, rowRule.key)) };
  const cols = { key: colRule.key, values: colRule.spread(numericParam(strategy, colRule.key)) };
  const cells = rows.values.map((rv) =>
    cols.values.map((cv) => {
      const variant = { ...strategy, [rows.key]: rv, [cols.key]: cv } as BacktestStrategy;
      return strategyIssue(variant) === null ? variant : null;
    }),
  );
  return { rows, cols, cells };
}

/** Grid coordinates of the user's own configuration (always present: factor 1 / step 0). */
export function centerCell(grid: SensitivityGrid, strategy: BacktestStrategy): [number, number] {
  const r = grid.rows.values.indexOf(roundTo(numericParam(strategy, grid.rows.key), 1));
  const c = grid.cols.values.indexOf(roundTo(numericParam(strategy, grid.cols.key), 1));
  return [Math.max(0, r), Math.max(0, c)];
}

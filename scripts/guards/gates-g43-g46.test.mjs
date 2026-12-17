import assert from "node:assert/strict";
import ts from "typescript";
import {
  checkFabricatedPe22,
  checkG45,
  checkG46,
  checkUserScopedSecSnapshot,
} from "./gates-g43-g46.mjs";

const runner =
  'spawn(["src/retrieval/live-ic.test.ts"], {env:{KANON_EVAL_MODE: offline ? "offline" : "live"}})';
const live = 'if(process.env.KANON_EVAL_MODE === "live") { askResearchIc(input) }';
const metered = "meterAiUsage(withDb, {usage})";
for (const [launch, consumer, api, count] of [
  [runner, live, metered, 0],
  [runner, `// ${live}`, metered, 1],
  [runner, live.replace("askResearchIc(input)", ""), metered, 1],
  [runner, live.replace("===", "!=="), metered, 1],
  ["", live, metered, 1],
  [runner.replace('"live"', '"offline"'), live, metered, 1],
  [runner, live, "meterAiUsage(withDb, {engine})", 1],
  [runner, live, "meterAiUsage(withDb, {usage:undefined})", 1],
  [runner, live, "meterAiUsage(withDb, {usage:null})", 1],
  [runner, live, "meterAiUsage(withDb, {usage:void 0})", 1],
  [runner, live, "", 1],
]) {
  const errors = [];
  checkG45(launch, consumer, api, errors);
  assert.equal(errors.length, count);
}

for (const [path, code, count] of [
  ["packages/ai/src/a.ts", "thesis.currentPrice / 22", 1],
  ["packages/core/src/b.ts", "(price) / (22)", 1],
  ["apps/web/src/features/valuation/example.tsx", "summary.currentPrice / 22", 1],
  ["packages/core/src/b.ts", "price / trailingEps; count / 22 // price / 22", 0],
]) {
  const errors = [];
  checkFabricatedPe22(path, ts.createSourceFile(path, code, ts.ScriptTarget.Latest), errors);
  assert.equal(errors.length, count, code);
}

for (const [path, code, violations] of [
  ["apps/web/src/app/api/ai/example.ts", "getSecSnapshot(tx, ticker)", 1],
  [
    "apps/web/src/app/api/ai/example.ts",
    'import {getSecSnapshot as load} from "@kanon/core/db"; load(tx, ticker)',
    1,
  ],
  ["apps/web/src/app/api/sec/[ticker]/route.ts", 'db["getSecSnapshot"](tx, ticker)', 1],
  ["apps/web/src/app/api/market/example.ts", "db.getSecSnapshot(tx, ticker)", 1],
  ["apps/web/src/app/api/ai/example.ts", "getSecSnapshotForUser(tx, ticker)", 1],
  [
    "apps/web/src/app/api/ai/example.ts",
    "getSecSnapshotForUser(tx, ticker, userId) // getSecSnapshot(tx, ticker)",
    0,
  ],
  ["apps/web/src/app/api/sec/[ticker]/manual-override.ts", "getSecSnapshot(tx, ticker)", 0],
]) {
  const errors = [];
  checkUserScopedSecSnapshot(path, ts.createSourceFile(path, code, ts.ScriptTarget.Latest), errors);
  assert.equal(errors.length, violations, `${path}: ${code}`);
}

const fields = ["bearProb", "baseProb", "bullProb", "driverInputs"];
const select = (names) =>
  `db.select({${names.map((name) => `${name}:valuationScenariosTable.${name}`).join(",")}}).from(valuationScenariosTable)`;
const resolve = (raw) => `function* resolveSynthesisOutcome(){return {rawEvidence:${raw}};}`;
const mcp = (expr) => `CreateQuarterlyReviewSchema.safeParse({applyStatusUpdates:${expr}})`;
for (const [rawSrc, names, mcpSrc, count] of [
  [
    resolve("inv.rawEvidence"),
    fields,
    mcp("args.applyStatusUpdates === undefined ? false : args.applyStatusUpdates"),
    0,
  ],
  [resolve("inv.rawEvidence + inv.investigationSummary"), fields, mcp("false"), 1],
  ["function* renamed(){return {rawEvidence:inv.rawEvidence};}", fields, mcp("false"), 1],
  ...fields.map((missing) => [
    resolve("inv.rawEvidence"),
    fields.filter((name) => name !== missing),
    mcp("false"),
    1,
  ]),
  ...[
    mcp("arg ?? true"),
    mcp("arg || true"),
    mcp("valid ? arg : true"),
    mcp("arg === undefined ? true : arg"),
    mcp("arg !== false"),
    mcp("true"),
    "CreateQuarterlyReviewSchema.safeParse({summary:'omitted'})",
  ].map((expr) => [resolve("inv.rawEvidence"), fields, expr, 1]),
]) {
  const errors = [];
  checkG46(rawSrc, select(names), mcpSrc, errors);
  assert.equal(errors.length, count, `${rawSrc}, ${names}, ${mcpSrc}`);
}

import assert from "node:assert/strict";
import ts from "typescript";
import { checkFabricatedPe22, checkUserScopedSecSnapshot } from "./wave-guards-w.mjs";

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

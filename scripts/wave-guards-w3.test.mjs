import assert from "node:assert/strict";
import {
  checkG47MaxDuration,
  checkG48ParserAndExportSafety,
  checkG49NoWeakMapOrSwallowedRouteErr,
  checkG50CiAndRuntimeParity,
  checkG51AllSensitiveTablesRls,
} from "./wave-guards-w3.mjs";

const ALL_MAX_ROUTES = [
  "apps/web/src/app/api/ai/agent/route.ts",
  "apps/web/src/app/api/ai/agent/ask/route.ts",
  "apps/web/src/app/api/ai/copilot/route.ts",
  "apps/web/src/app/api/sec/[ticker]/route.ts",
  "apps/web/src/app/api/sec/[ticker]/filing/route.ts",
  "apps/web/src/app/api/sec/[ticker]/redline/route.ts",
  "apps/web/src/app/api/sec/[ticker]/segments/route.ts",
  "apps/web/src/app/api/market/bootstrap/route.ts",
  "apps/web/src/app/api/market/refresh-prices/route.ts",
  "apps/web/src/app/api/internal/jobs/tick/route.ts",
];

// G47 positive + negative
const validRoutes = Object.fromEntries(
  ALL_MAX_ROUTES.map((r) => [r, "export const maxDuration = 60;"]),
);
const err47Pos = [];
checkG47MaxDuration(validRoutes, err47Pos);
assert.equal(err47Pos.length, 0);

const err47Neg = [];
checkG47MaxDuration(
  { ...validRoutes, [ALL_MAX_ROUTES[0]]: "export const dynamic = 'force-dynamic';" },
  err47Neg,
);
assert.equal(err47Neg.length, 1);

// G48 positive + negative (XLSX order, ReDoS regex, non-finite check)
const err48Pos = [];
checkG48ParserAndExportSafety(
  {
    "packages/core/src/export/xlsx/xlsx-xml.ts":
      "escapeXmlEntities(neutralizeSpreadsheetString(stripInvalidXml10Chars(v)))",
    "packages/ai/src/intake/pdf-cmap.ts": "scanKeywordBlocks(s, 'beginbfchar', 'endbfchar')",
    "packages/core/src/math/performance/ledger-cash.ts":
      "if (!Number.isFinite(cash)) throw new Error('x');",
    "packages/core/src/math/performance/ibkr-flex-parser.ts":
      "if (!Number.isFinite(expected)) return false;",
  },
  err48Pos,
);
assert.equal(err48Pos.length, 0);

const err48Neg = [];
checkG48ParserAndExportSafety(
  {
    "packages/core/src/export/xlsx/xlsx-xml.ts": "escapeXml(neutralizeSpreadsheetString(v))",
    "packages/ai/src/intake/pdf-cmap.ts": "const re = /begin([\\s\\S]*?)end/g;",
    "packages/core/src/math/performance/ledger-cash.ts": "return cash + delta;",
  },
  err48Neg,
);
assert.equal(err48Neg.length, 3);

// G49 positive + negative
const err49Pos = [];
checkG49NoWeakMapOrSwallowedRouteErr(
  {
    "packages/core/src/db/repositories/library/discipline-mutations.ts": "const cache = new Map();",
    "apps/web/src/app/api/market/bootstrap/route.ts":
      "logStructuredApiEvent({ message: String(err) });",
  },
  err49Pos,
);
assert.equal(err49Pos.length, 0);

const err49Neg = [];
checkG49NoWeakMapOrSwallowedRouteErr(
  {
    "packages/core/src/db/repositories/library/discipline-mutations.ts":
      "const cache = new WeakMap<KanonDb, unknown>();",
    "apps/web/src/app/api/market/bootstrap/route.ts": "catch (err) { void err; return null; }",
  },
  err49Neg,
);
assert.equal(err49Neg.length, 2);

// G50 positive + negative
const CRON_ENV_VAR = `$` + `{CRON_SECRET:-}`;
const validParity = {
  ".github/workflows/ci.yml": "run: pnpm check && pnpm test && pnpm eval",
  ".github/workflows/earnings-poll.yml": `if [ -z "${CRON_ENV_VAR}" ]; then echo 'err'; exit 1; fi`,
  "apps/web/package.json": JSON.stringify({ dependencies: { zod: "^4.0.0" }, devDependencies: {} }),
  "apps/web/playwright.config.ts": "delete webServerEnv.GEMINI_API_KEY;",
  "apps/web/src/app/global-error.tsx": 'import "./globals.css";',
};
const err50Pos = [];
checkG50CiAndRuntimeParity(validParity, err50Pos);
assert.equal(err50Pos.length, 0);

const err50Neg = [];
checkG50CiAndRuntimeParity(
  {
    ".github/workflows/ci.yml": "run: pnpm test",
    ".github/workflows/earnings-poll.yml": `if [ -z "${CRON_ENV_VAR}" ]; then exit 0; fi`,
    "apps/web/package.json": JSON.stringify({
      dependencies: {},
      devDependencies: { zod: "^4.0.0" },
    }),
    "apps/web/playwright.config.ts": "const env = { ...process.env };",
    "apps/web/src/app/global-error.tsx": "export default function GlobalError() { return null; }",
  },
  err50Neg,
);
assert.equal(err50Neg.length, 5);

// G51 positive + negative
const err51Pos = [];
checkG51AllSensitiveTablesRls(
  "const RLS_SYSTEM_EXEMPT = new Set<string>(); const RLS_STAGE6_PENDING = new Set<string>(); expect(rlsCoveredTables.size).toBe(49);",
  err51Pos,
);
assert.equal(err51Pos.length, 0);

const err51Neg = [];
checkG51AllSensitiveTablesRls(
  'const RLS_SYSTEM_EXEMPT = new Set(["users"]); const RLS_STAGE6_PENDING = new Set<string>(); expect(rlsCoveredTables.size).toBe(44);',
  err51Neg,
);
assert.equal(err51Neg.length, 1);

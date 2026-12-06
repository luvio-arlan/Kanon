import fs from "node:fs";
import path from "node:path";

const MAX_DURATION_ROUTES = [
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

function walkTsFiles(dirPath, predicate) {
  if (!fs.existsSync(dirPath)) return [];
  const files = [];
  for (const entry of fs.readdirSync(dirPath, { withFileTypes: true })) {
    const fullPath = path.join(dirPath, entry.name);
    if (entry.isDirectory()) {
      files.push(...walkTsFiles(fullPath, predicate));
    } else if (predicate(entry.name, fullPath)) {
      files.push(fullPath);
    }
  }
  return files;
}

function readOptional(root, relPath) {
  const fullPath = path.join(root, relPath);
  if (!fs.existsSync(fullPath)) return null;
  return fs.readFileSync(fullPath, "utf8");
}

function pushErr(errors, file, rule, message) {
  errors.push(`${file}: [${rule}] ${message}`);
}

/** G47: Long-running AI, SEC, market & cron routes must export maxDuration. */
export function checkG47MaxDuration(filesByRelPath, errors) {
  for (const relPath of MAX_DURATION_ROUTES) {
    const content = filesByRelPath[relPath] ?? "";
    if (!/export\s+const\s+maxDuration\s*=\s*[1-9]\d*\s*;/.test(content)) {
      pushErr(
        errors,
        relPath,
        "G47 serverless-max-duration",
        "Long-running route must explicitly export a positive integer `maxDuration`.",
      );
    }
  }
}

function checkG48File(norm, content, errors) {
  const isBuggyXlsxOrder =
    norm.startsWith("packages/core/src/export/xlsx/") &&
    /escapeXml\s*\(\s*neutralizeSpreadsheetString\s*\(/.test(content);
  const isMissingSafeXlsxOrder =
    norm === "packages/core/src/export/xlsx/xlsx-xml.ts" &&
    !content.includes("escapeXmlEntities(neutralizeSpreadsheetString(stripInvalidXml10Chars(");
  if (isBuggyXlsxOrder || isMissingSafeXlsxOrder) {
    pushErr(
      errors,
      norm,
      "G48 parser-and-export-safety",
      "Always strip invalid XML chars & neutralize formula prefixes before escaping XML entities.",
    );
  }
  const isBoundedParserDir =
    norm.startsWith("packages/ai/src/intake/") ||
    norm.startsWith("packages/core/src/math/performance/ibkr/");
  if (isBoundedParserDir && content.includes("([\\s\\S]*?)")) {
    pushErr(
      errors,
      norm,
      "G48 parser-and-export-safety",
      "Non-greedy wildcard regex `([\\s\\S]*?)` risks ReDoS; use bounded linear scanning.",
    );
  }
  const requiresFiniteCheck =
    norm === "packages/core/src/math/performance/ledger-cash.ts" ||
    norm === "packages/core/src/math/performance/ibkr-flex-parser.ts";
  if (requiresFiniteCheck && !content.includes("!Number.isFinite(")) {
    pushErr(
      errors,
      norm,
      "G48 parser-and-export-safety",
      "Financial replay/parser must fail closed on non-finite numbers via `!Number.isFinite(...)`.",
    );
  }
}

/** G48: XLSX sanitization ordering, linear-time PDF/IBKR scans, and finite ledger math. */
export function checkG48ParserAndExportSafety(sourceMap, errors) {
  for (const [relPath, content] of Object.entries(sourceMap)) {
    checkG48File(relPath.replaceAll("\\", "/"), content, errors);
  }
}

/** G49: No transaction-keyed WeakMap in DB layer and no swallowed `void err;` in API routes. */
export function checkG49NoWeakMapOrSwallowedRouteErr(sourceMap, errors) {
  for (const [relPath, content] of Object.entries(sourceMap)) {
    const norm = relPath.replaceAll("\\", "/");
    if (norm.startsWith("packages/core/src/db/") && /WeakMap\s*<\s*KanonDb/.test(content)) {
      pushErr(
        errors,
        norm,
        "G49 no-tx-weakmap-or-swallowed-route-err",
        "Never key process cache on `WeakMap<KanonDb>`; transactional wrappers allocate per request.",
      );
    }
    if (
      norm.startsWith("apps/web/src/app/api/") &&
      norm.endsWith("/route.ts") &&
      content.includes("void err;")
    ) {
      pushErr(
        errors,
        norm,
        "G49 no-tx-weakmap-or-swallowed-route-err",
        "Route handlers must not swallow errors with `void err;`; log structured context or handle explicitly.",
      );
    }
  }
}

/** G50: CI workflows, Next.js dependency manifest, Playwright env isolation, and global error CSS. */
export function checkG50CiAndRuntimeParity(filesByRelPath, errors) {
  const ci = filesByRelPath[".github/workflows/ci.yml"] ?? "";
  if (!ci.includes("pnpm eval")) {
    pushErr(
      errors,
      ".github/workflows/ci.yml",
      "G50 ci-and-runtime-manifest-parity",
      "CI must run `pnpm eval`.",
    );
  }
  const poll = filesByRelPath[".github/workflows/earnings-poll.yml"] ?? "";
  if (poll.includes("CRON_SECRET") && poll.includes("exit 0") && !poll.includes("exit 1")) {
    pushErr(
      errors,
      ".github/workflows/earnings-poll.yml",
      "G50 ci-and-runtime-manifest-parity",
      "Missing CRON_SECRET must fail the scheduled job (`exit 1`), not silently succeed.",
    );
  }
  const webPkgRaw = filesByRelPath["apps/web/package.json"] ?? "{}";
  const webPkg = JSON.parse(webPkgRaw);
  if (!webPkg.dependencies?.zod || webPkg.devDependencies?.zod) {
    pushErr(
      errors,
      "apps/web/package.json",
      "G50 ci-and-runtime-manifest-parity",
      "`zod` must live in `dependencies` (not `devDependencies`) for production bundling.",
    );
  }
  const pw = filesByRelPath["apps/web/playwright.config.ts"] ?? "";
  if (!pw.includes("GEMINI_API_KEY")) {
    pushErr(
      errors,
      "apps/web/playwright.config.ts",
      "G50 ci-and-runtime-manifest-parity",
      "Playwright webServer env must strip `GEMINI_API_KEY` for deterministic offline runs.",
    );
  }
  const globalErr = filesByRelPath["apps/web/src/app/global-error.tsx"] ?? "";
  if (!globalErr.includes("./globals.css")) {
    pushErr(
      errors,
      "apps/web/src/app/global-error.tsx",
      "G50 ci-and-runtime-manifest-parity",
      "`global-error.tsx` replaces the root layout and must import `./globals.css`.",
    );
  }
}

/** G51: All sensitive system and tenant tables must be protected under PostgreSQL RLS. */
export function checkG51AllSensitiveTablesRls(repoTestSource, errors) {
  const exemptEmpty = /RLS_SYSTEM_EXEMPT\s*=\s*new\s+Set(?:<string>)?\(\s*\)/.test(repoTestSource);
  const pendingEmpty = /RLS_STAGE6_PENDING\s*=\s*new\s+Set(?:<string>)?\(\s*\)/.test(
    repoTestSource,
  );
  const match = repoTestSource.match(/expect\(rlsCoveredTables\.size\)\.toBe\((\d+)\)/);
  const count = match ? Number(match[1]) : 0;
  if (!exemptEmpty || !pendingEmpty || count < 49) {
    pushErr(
      errors,
      "packages/core/src/db/repository.test.ts",
      "G51 all-sensitive-tables-rls",
      "Sensitive tables must retain empty RLS exempt/pending sets and >= 49 RLS-covered tables.",
    );
  }
}

export function checkWaveGuardsW3(root, errors) {
  const routeMap = {};
  for (const relPath of MAX_DURATION_ROUTES) {
    routeMap[relPath] = readOptional(root, relPath) ?? "";
  }
  checkG47MaxDuration(routeMap, errors);

  const scannedDirs = [
    path.join(root, "packages/core/src/export/xlsx"),
    path.join(root, "packages/ai/src/intake"),
    path.join(root, "packages/core/src/math/performance/ibkr"),
    path.join(root, "packages/core/src/db"),
  ];
  const sourceMap = {};
  for (const dir of scannedDirs) {
    for (const full of walkTsFiles(dir, (n) => n.endsWith(".ts") && !n.endsWith(".test.ts"))) {
      sourceMap[path.relative(root, full)] = fs.readFileSync(full, "utf8");
    }
  }
  for (const rel of [
    "packages/core/src/math/performance/ledger-cash.ts",
    "packages/core/src/math/performance/ibkr-flex-parser.ts",
  ]) {
    const content = readOptional(root, rel);
    if (content !== null) sourceMap[rel] = content;
  }
  for (const full of walkTsFiles(
    path.join(root, "apps/web/src/app/api"),
    (n) => n === "route.ts",
  )) {
    sourceMap[path.relative(root, full)] = fs.readFileSync(full, "utf8");
  }
  checkG48ParserAndExportSafety(sourceMap, errors);
  checkG49NoWeakMapOrSwallowedRouteErr(sourceMap, errors);

  const parityFiles = {};
  for (const rel of [
    ".github/workflows/ci.yml",
    ".github/workflows/earnings-poll.yml",
    "apps/web/package.json",
    "apps/web/playwright.config.ts",
    "apps/web/src/app/global-error.tsx",
  ]) {
    parityFiles[rel] = readOptional(root, rel) ?? "";
  }
  checkG50CiAndRuntimeParity(parityFiles, errors);
  checkG51AllSensitiveTablesRls(
    readOptional(root, "packages/core/src/db/repository.test.ts") ?? "",
    errors,
  );
}

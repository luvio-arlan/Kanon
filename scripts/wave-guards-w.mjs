import fs from "node:fs";
import ts from "typescript";

const SEC_SNAPSHOT_SCOPE_RE = /^apps\/web\/src\/app\/api\/(ai|theses|market|mcp|export|sec)\//;
const GLOBAL_SEC_ALLOWLIST = new Set(["apps/web/src/app/api/sec/[ticker]/manual-override.ts"]);

function isProperty(node, name) {
  return ts.isPropertyAssignment(node) && node.name.text === name;
}

function completeValuationSelect(node) {
  if (!ts.isCallExpression(node) || calledTargetName(node.expression) !== "from") return false;
  if (node.arguments[0]?.getText() !== "valuationScenariosTable") return false;
  const select = node.expression.expression;
  if (!select || !ts.isCallExpression(select) || calledTargetName(select.expression) !== "select")
    return false;
  const fields = select.arguments[0];
  if (!fields || !ts.isObjectLiteralExpression(fields)) return false;
  return ["bearProb", "baseProb", "bullProb", "driverInputs"].every((name) =>
    fields.properties.some(
      (p) => isProperty(p, name) && p.initializer.getText() === `valuationScenariosTable.${name}`,
    ),
  );
}

function defaultsTrue(expr) {
  const value = ts.skipOuterExpressions(expr);
  if (value.kind === ts.SyntaxKind.TrueKeyword) return true;
  if (ts.isConditionalExpression(value)) {
    return defaultsTrue(value.whenFalse) || defaultsTrue(value.whenTrue);
  }
  if (!ts.isBinaryExpression(value)) return false;
  const op = value.operatorToken.kind;
  if (op === ts.SyntaxKind.QuestionQuestionToken || op === ts.SyntaxKind.BarBarToken) {
    return defaultsTrue(value.right);
  }
  const isNotEq =
    op === ts.SyntaxKind.ExclamationEqualsEqualsToken ||
    op === ts.SyntaxKind.ExclamationEqualsToken;
  return isNotEq && ts.skipOuterExpressions(value.right).kind === ts.SyntaxKind.FalseKeyword;
}

function hasUnsafeMcpApply(mcpAst) {
  const safeParse = contains(
    mcpAst,
    (n) =>
      ts.isCallExpression(n) &&
      calledTargetName(n.expression) === "safeParse" &&
      n.arguments[0] &&
      ts.isObjectLiteralExpression(n.arguments[0]) &&
      n.arguments[0].properties.some(
        (p) =>
          (isProperty(p, "applyStatusUpdates") && !defaultsTrue(p.initializer)) ||
          (ts.isShorthandPropertyAssignment(p) && p.name.text === "applyStatusUpdates"),
      ),
  );
  const badProp = contains(
    mcpAst,
    (p) => isProperty(p, "applyStatusUpdates") && defaultsTrue(p.initializer),
  );
  return !safeParse || badProp;
}

export function checkG46(runAgentSrc, snapshotHashSrc, mcpWriteSrc, errors) {
  const parse = (src) => ts.createSourceFile("source.ts", src, ts.ScriptTarget.Latest, true);
  const resolver = parse(runAgentSrc).statements.find(
    (s) => ts.isFunctionDeclaration(s) && s.name?.text === "resolveSynthesisOutcome",
  );
  if (
    !resolver ||
    contains(
      resolver,
      (p) =>
        isProperty(p, "rawEvidence") &&
        contains(p.initializer, (n) => ts.isIdentifier(n) && n.text === "investigationSummary"),
    )
  )
    errors.push("G46: resolveSynthesisOutcome must keep investigation prose out of rawEvidence.");
  if (!contains(parse(snapshotHashSrc), completeValuationSelect))
    errors.push(
      "G46: include scenario probabilities and driverInputs in the valuation snapshot select.",
    );
  if (hasUnsafeMcpApply(parse(mcpWriteSrc)))
    errors.push("G46: MCP draft review must require explicit opt-in for status updates.");
}

export function checkW0cIntegrityGuards(errors) {
  const read = (path) => fs.readFileSync(path, "utf8");
  checkG46(
    read("packages/ai/src/agent/run-research-agent.ts"),
    read("packages/core/src/db/repositories/enterprise/ic-snapshot-hash.ts"),
    read("apps/web/src/app/api/mcp/_mcp-write-tools.ts"),
    errors,
  );
}

function contains(node, predicate) {
  return (
    predicate(node) ||
    Boolean(ts.forEachChild(node, (child) => contains(child, predicate) || undefined))
  );
}

function isEmptyUsageExpr(expr) {
  const unwrapped = ts.skipOuterExpressions(expr);
  if (unwrapped.kind === ts.SyntaxKind.NullKeyword) return true;
  if (ts.isIdentifier(unwrapped) && unwrapped.text === "undefined") return true;
  return ts.isVoidExpression(unwrapped);
}

function hasUsage(node) {
  const arg = node.arguments.find((a) => ts.isObjectLiteralExpression(a));
  return (
    arg &&
    ts.isObjectLiteralExpression(arg) &&
    arg.properties.some(
      (p) =>
        p.name?.text === "usage" &&
        (ts.isShorthandPropertyAssignment(p) ||
          (ts.isPropertyAssignment(p) && !isEmptyUsageExpr(p.initializer))),
    )
  );
}

export function checkG45(runner, live, route, errors) {
  const parse = (source) => ts.createSourceFile("source.ts", source, ts.ScriptTarget.Latest, true);
  const launch = parse(runner);
  const mode = contains(
    launch,
    (n) =>
      ts.isPropertyAssignment(n) &&
      n.name.getText() === "KANON_EVAL_MODE" &&
      contains(n.initializer, (v) => ts.isStringLiteral(v) && v.text === "live"),
  );
  const included = contains(
    launch,
    (n) => ts.isStringLiteral(n) && n.text === "src/retrieval/live-ic.test.ts",
  );
  const consumer = contains(
    parse(live),
    (n) =>
      ts.isIfStatement(n) &&
      ts.isBinaryExpression(n.expression) &&
      n.expression.operatorToken.kind === ts.SyntaxKind.EqualsEqualsEqualsToken &&
      n.expression.left.getText() === "process.env.KANON_EVAL_MODE" &&
      n.expression.right.text === "live" &&
      contains(
        n.thenStatement,
        (child) =>
          ts.isCallExpression(child) && calledTargetName(child.expression) === "askResearchIc",
      ),
  );
  if (!mode || !included || !consumer)
    errors.push("G45: run-evals must launch a live-mode askResearchIc evaluation.");
  const api = parse(route);
  const names = collectAliasSet(api, "meterAiUsage");
  const call = (n) => ts.isCallExpression(n) && names.has(calledTargetName(n.expression));
  if (!contains(api, call) || contains(api, (n) => call(n) && !hasUsage(n)))
    errors.push("G45: agent route must explicitly pass usage to meterAiUsage.");
}

export function checkLiveEvalAndUsage(errors) {
  const read = (path) => fs.readFileSync(path, "utf8");
  checkG45(
    read("packages/ai/evals/run-evals.mjs"),
    read("packages/ai/src/retrieval/live-ic.test.ts"),
    read("apps/web/src/app/api/ai/agent/route.ts"),
    errors,
  );
}

function collectAliasSet(sf, canonicalName) {
  const names = new Set([canonicalName]);
  for (const statement of sf.statements) {
    if (!ts.isImportDeclaration(statement)) continue;
    const bindings = statement.importClause?.namedBindings;
    if (!bindings || !ts.isNamedImports(bindings)) continue;
    for (const item of bindings.elements) {
      if (item.propertyName?.text === canonicalName) names.add(item.name.text);
    }
  }
  return names;
}

function calledTargetName(fn) {
  if (ts.isPropertyAccessExpression(fn)) return fn.name.text;
  if (ts.isElementAccessExpression(fn) && ts.isStringLiteral(fn.argumentExpression)) {
    return fn.argumentExpression.text;
  }
  return ts.isIdentifier(fn) ? fn.text : null;
}

function inspectSnapshotCall(path, node, globalNames, userNames, errors) {
  const target = calledTargetName(node.expression);
  if (!target) return;
  if (globalNames.has(target)) {
    errors.push(
      `${path} [user-scoped-sec-snapshot] Use getSecSnapshotForUser with the authenticated user.`,
    );
    return;
  }
  if (userNames.has(target) && node.arguments.length < 3) {
    errors.push(
      `${path} [user-scoped-sec-snapshot] getSecSnapshotForUser requires an explicit userId 3rd argument.`,
    );
  }
}

export function checkUserScopedSecSnapshot(path, sf, errors) {
  if (!SEC_SNAPSHOT_SCOPE_RE.test(path) || GLOBAL_SEC_ALLOWLIST.has(path)) return;
  const globalNames = collectAliasSet(sf, "getSecSnapshot");
  const userNames = collectAliasSet(sf, "getSecSnapshotForUser");
  function walk(node) {
    if (ts.isCallExpression(node)) inspectSnapshotCall(path, node, globalNames, userNames, errors);
    ts.forEachChild(node, walk);
  }
  walk(sf);
}

export function checkFabricatedPe22(path, sf, errors) {
  if (!/^(?:packages\/(?:ai|core)|apps\/web)\/src\//.test(path)) return;
  function walk(node) {
    if (ts.isBinaryExpression(node) && node.operatorToken.kind === ts.SyntaxKind.SlashToken) {
      const price = calledTargetName(ts.skipOuterExpressions(node.left));
      const multiple = ts.skipOuterExpressions(node.right);
      if (
        (price === "currentPrice" || price === "price") &&
        ts.isNumericLiteral(multiple) &&
        Number(multiple.text) === 22
      ) {
        errors.push(
          `${path} [no-fabricated-pe22-fallback] Use reported positive EPS or omit Reverse-DCF.`,
        );
      }
    }
    ts.forEachChild(node, walk);
  }
  walk(sf);
}

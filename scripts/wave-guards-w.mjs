import ts from "typescript";

const SEC_SNAPSHOT_SCOPE_RE = /^apps\/web\/src\/app\/api\/(ai|theses|market|mcp|export|sec)\//;
const GLOBAL_SEC_ALLOWLIST = new Set(["apps/web/src/app/api/sec/[ticker]/manual-override.ts"]);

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

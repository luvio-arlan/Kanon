import fs from "node:fs";
import path from "node:path";
import ts from "typescript";

const MUTATION_METHODS = new Set(["POST", "PATCH", "PUT", "DELETE"]);

function walkRouteFiles(dirPath, results) {
  if (!fs.existsSync(dirPath)) return;
  for (const entry of fs.readdirSync(dirPath, { withFileTypes: true })) {
    const full = path.join(dirPath, entry.name);
    if (entry.isDirectory()) walkRouteFiles(full, results);
    else if (entry.isFile() && entry.name === "route.ts") results.push(full);
  }
}

function isExported(node) {
  return Boolean(node.modifiers?.some((m) => m.kind === ts.SyntaxKind.ExportKeyword));
}

function getFnLikeBody(init) {
  if (!init) return null;
  if (ts.isArrowFunction(init) || ts.isFunctionExpression(init)) return init.body;
  return null;
}

function collectDeclFunctions(stmt, onFound) {
  if (ts.isFunctionDeclaration(stmt) && stmt.name && stmt.body) {
    onFound(stmt.name.text, stmt.name, stmt.body);
    return;
  }
  if (!ts.isVariableStatement(stmt)) return;
  for (const decl of stmt.declarationList.declarations) {
    const body = ts.isIdentifier(decl.name) ? getFnLikeBody(decl.initializer) : null;
    if (body) onFound(decl.name.text, decl.name, body);
  }
}

function collectHelperCallMap(sf) {
  const localFns = new Map();
  for (const stmt of sf.statements) {
    collectDeclFunctions(stmt, (name, _node, body) => localFns.set(name, body));
  }
  return localFns;
}

function collectExportedHandlers(sf) {
  const handlers = [];
  for (const stmt of sf.statements) {
    if (!isExported(stmt)) continue;
    collectDeclFunctions(stmt, (name, nameNode, body) => {
      if (name === "GET" || MUTATION_METHODS.has(name)) {
        handlers.push({ name, pos: nameNode.getStart(sf), body });
      }
    });
  }
  return handlers;
}

function collectExportedMutationHandlers(sf) {
  const handlers = [];
  for (const stmt of sf.statements) {
    if (!isExported(stmt)) continue;
    collectDeclFunctions(stmt, (name, nameNode, body) => {
      if (MUTATION_METHODS.has(name)) {
        handlers.push({ name, pos: nameNode.getStart(sf), body });
      }
    });
  }
  return handlers;
}

const RATE_LIMIT_EXEMPT_ROUTES = new Set([
  "apps/web/src/app/api/internal/jobs/tick/route.ts",
  "apps/web/src/app/api/auth/logout/route.ts",
]);
const RATE_LIMIT_GUARD_RE = /^check\w*RateLimit$/;

const CRON_AUTH_ROUTES = new Set(["apps/web/src/app/api/internal/jobs/tick/route.ts"]);

function calleeMatches(callee, targetName) {
  return targetName instanceof RegExp ? targetName.test(callee) : callee === targetName;
}

function callSatisfiesTargetGuard(callExpr, targetName, localFns, seen) {
  if (!ts.isIdentifier(callExpr.expression)) return false;
  const callee = callExpr.expression.text;
  if (calleeMatches(callee, targetName)) return true;
  const helperBody = localFns.get(callee);
  if (!helperBody || seen.has(callee)) return false;
  seen.add(callee);
  return nodeCallsTargetGuard(helperBody, targetName, localFns, seen);
}

function nodeCallsTargetGuard(root, targetName, localFns, seen = new Set()) {
  let found = false;
  function visit(node) {
    if (found) return;
    if (ts.isCallExpression(node) && callSatisfiesTargetGuard(node, targetName, localFns, seen)) {
      found = true;
      return;
    }
    ts.forEachChild(node, visit);
  }
  visit(root);
  return found;
}

function checkHandlerGuards({ rel, sf, handler, localFns, errors }) {
  const line = sf.getLineAndCharacterOfPosition(handler.pos).line + 1;
  const requiredGuard = CRON_AUTH_ROUTES.has(rel) ? "verifyCronSecret" : "verifySameOrigin";
  if (!nodeCallsTargetGuard(handler.body, requiredGuard, localFns)) {
    errors.push(
      `${rel}:${line} [api-mutation-csrf-guard] Exported ${handler.name} handler does not call ${requiredGuard}(request, startedAt).`,
    );
  }
  if (RATE_LIMIT_EXEMPT_ROUTES.has(rel)) return;
  if (nodeCallsTargetGuard(handler.body, RATE_LIMIT_GUARD_RE, localFns)) return;
  errors.push(
    `${rel}:${line} [api-mutation-rate-limit] Exported ${handler.name} handler does not call a check*RateLimit helper.`,
  );
}

export const READ_RATE_LIMITED_ROUTES = new Set([
  "apps/web/src/app/api/portfolio/risk/route.ts",
  "apps/web/src/app/api/portfolio/performance/route.ts",
  "apps/web/src/app/api/portfolio/attribution/route.ts",
  "apps/web/src/app/api/portfolio/calibration/route.ts",
  "apps/web/src/app/api/theses/[id]/revisions/route.ts",
  "apps/web/src/app/api/lab/backtests/[id]/route.ts",
  "apps/web/src/app/api/auth/me/route.ts",
]);

export function checkRouteRateLimitPlacement(rel, content) {
  const sf = ts.createSourceFile(rel, content, ts.ScriptTarget.Latest, true);
  const localFns = collectHelperCallMap(sf);
  const found = [];
  for (const handler of collectExportedHandlers(sf)) {
    const line = sf.getLineAndCharacterOfPosition(handler.pos).line + 1;
    const text = handler.body.getText(sf);
    const ipAt = text.indexOf("checkPersistentRateLimit(");
    const authAt = text.indexOf("requireWorkspaceContext(");
    if (ipAt >= 0 && authAt >= 0 && ipAt < authAt) {
      found.push(
        `${rel}:${line} [api-rate-limit-after-auth] ${handler.name} rate-limits by IP before requireWorkspaceContext; authenticate first, then checkPrincipalRateLimit(auth.user.id, …).`,
      );
    }
    const needsReadLimit = handler.name === "GET" && READ_RATE_LIMITED_ROUTES.has(rel);
    if (needsReadLimit && !nodeCallsTargetGuard(handler.body, RATE_LIMIT_GUARD_RE, localFns)) {
      found.push(
        `${rel}:${line} [api-read-rate-limit] Heavy read GET handler does not call a check*RateLimit helper.`,
      );
    }
  }
  return found;
}

export function checkApiMutationCsrfGuard(rootDir, errors) {
  const apiRoot = path.join(rootDir, "apps/web/src/app/api");
  const routes = [];
  walkRouteFiles(apiRoot, routes);

  for (const filePath of routes) {
    const rel = path.relative(rootDir, filePath).split(path.sep).join("/");
    const content = fs.readFileSync(filePath, "utf8");
    const sf = ts.createSourceFile(filePath, content, ts.ScriptTarget.Latest, true);
    const localFns = collectHelperCallMap(sf);
    for (const handler of collectExportedMutationHandlers(sf)) {
      checkHandlerGuards({ rel, sf, handler, localFns, errors });
    }
    errors.push(...checkRouteRateLimitPlacement(rel, content));
  }
}

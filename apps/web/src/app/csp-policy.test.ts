import assert from "node:assert/strict";
import test from "node:test";
import { buildContentSecurityPolicy, createScriptNonce, usesScriptNonce } from "./csp-policy";

test("dynamic app routes get a nonce policy without unsafe-inline scripts", () => {
  const nonce = createScriptNonce();
  const csp = buildContentSecurityPolicy({ nonce, isProd: true });
  assert.match(
    csp,
    new RegExp(`script-src 'self' 'nonce-${nonce.replace(/[+/=]/g, "\\$&")}' 'strict-dynamic'`),
  );
  assert.doesNotMatch(csp.split(";")[1] ?? "", /unsafe-inline|unsafe-eval/);
  assert.match(csp, /img-src 'self' data: blob:;/);
});

test("only dynamically rendered app routes use nonces", () => {
  assert.equal(usesScriptNonce("/"), true);
  assert.equal(usesScriptNonce("/thesis/abc"), true);
  assert.equal(usesScriptNonce("/lab"), true);
  assert.equal(usesScriptNonce("/login"), false);
  assert.equal(usesScriptNonce("/sample/nvda"), false);
  assert.equal(usesScriptNonce("/laboratory"), false);
});

test("nonces are unique per request", () => {
  assert.notEqual(createScriptNonce(), createScriptNonce());
});

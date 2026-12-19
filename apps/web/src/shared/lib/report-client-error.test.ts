import assert from "node:assert/strict";
import test from "node:test";
import { buildClientErrorReport, createReportThrottle } from "./report-client-error";

function errorWith(name: string, message: string, frame: string) {
  const err = new Error(message);
  err.name = name;
  err.stack = `${name}: ${message}\n    at ${frame}\n    at other (x.js:1:1)`;
  return err;
}

test("different client errors get different digests and carry a useful summary", () => {
  const a = buildClientErrorReport(
    errorWith("TypeError", "x is undefined", "renderRow (chunk.js:10:5)"),
    "render",
    "canvas",
    "/thesis/[id]",
  );
  const b = buildClientErrorReport(
    errorWith("RangeError", "bad length", "sortRows (chunk.js:20:1)"),
    "render",
    "canvas",
    "/thesis/[id]",
  );
  assert.notEqual(a.digest, b.digest);
  assert.match(a.summary, /^TypeError: x is undefined @ renderRow/);
  assert.equal(a.component, "canvas");
});

test("summaries redact emails and numbers so the digest groups the same error class", () => {
  const one = buildClientErrorReport(
    errorWith("Error", "user a@b.com row 12 failed", "f (c.js:1:1)"),
    "fetch",
    "app",
    "/",
  );
  const two = buildClientErrorReport(
    errorWith("Error", "user c@d.org row 99 failed", "f (c.js:7:3)"),
    "fetch",
    "app",
    "/",
  );
  assert.equal(one.digest, two.digest);
  assert.doesNotMatch(one.summary, /@b\.com|12/);
});

test("throttle drops repeats of the same digest and caps the per-minute volume", () => {
  let clock = 0;
  const allow = createReportThrottle({ dedupeMs: 1000, maxPerMinute: 2, now: () => clock });
  assert.equal(allow("a"), true);
  assert.equal(allow("a"), false);
  assert.equal(allow("b"), true);
  assert.equal(allow("c"), false);
  clock = 61_000;
  assert.equal(allow("a"), true);
});

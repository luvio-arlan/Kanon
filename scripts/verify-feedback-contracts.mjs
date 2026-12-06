import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";

/** WP2 friction log: POST /api/feedback contract (auth, CSRF, 4 KB ceiling, strict body, rate limit). */

const CONTEXT = {
  thesisId: null,
  step: null,
  buildId: "contract",
  viewport: { width: 1280, height: 800 },
};

function note(route, body, context = CONTEXT) {
  return JSON.stringify({ route, body, context });
}

export async function verifyFeedbackContracts({ fetchJson, nvdaId, cookieA, cookieB }) {
  const post = (body, cookie, headers = {}) =>
    fetchJson("/api/feedback", { method: "POST", body, headers }, cookie);

  const unauth = await post(note("/", "未登录"), "");
  assert.equal(unauth.status, 401, "WP2: anonymous feedback must be rejected");

  const csrf = await post(note("/", "跨站"), cookieA, { "Sec-Fetch-Site": "cross-site" });
  assert.equal(csrf.status, 403, "WP2: cross-site feedback must fail CSRF");

  const ctxA = { ...CONTEXT, thesisId: nvdaId, step: 4 };
  const okA = await post(note(`/thesis/${nvdaId}`, "估值表切换卡顿", ctxA), cookieA);
  assert.equal(okA.status, 201, JSON.stringify(okA.data));
  assert.match(okA.data.id, /^fb_/);

  const tooLarge = await post(note("/", "记".repeat(1366)), cookieA);
  assert.equal(tooLarge.status, 413, "WP2: body above 4 KB must be rejected");
  assert.equal(tooLarge.data.code, "PAYLOAD_TOO_LARGE");

  const spoof = await post(
    JSON.stringify({ route: "/", body: "冒名", context: CONTEXT, userId: "someone-else" }),
    cookieA,
  );
  assert.equal(spoof.status, 400, "WP2: request body must not carry a user id");

  const missingCtx = await post(JSON.stringify({ route: "/", body: "缺上下文" }), cookieA);
  assert.equal(missingCtx.status, 400);

  const okB = await post(note("/", "搜索框没有清除按钮"), cookieB);
  assert.equal(okB.status, 201);

  let saw429 = false;
  for (let i = 0; i < 21 && !saw429; i += 1) {
    saw429 = (await post(note("/", `连发 ${i}`), cookieB)).status === 429;
  }
  assert.equal(saw429, true, "WP2: feedback must be rate-limited per user");
}

/** Runs `pnpm feedback:export` against the stopped server's PGlite dir; asserts grouping + context. */
export function verifyFeedbackExport({ root, dataDir }) {
  const md = execFileSync("pnpm", ["--silent", "--filter", "@kanon/core", "feedback:export"], {
    cwd: root,
    env: { ...process.env, DATABASE_URL_MIGRATE: "", KANON_DATA_DIR: dataDir },
    encoding: "utf8",
  });
  assert.match(md, /^# KANON 摩擦日志 · open/m);
  assert.match(md, /^## `\/` · \d+$/m, "export must group notes under their route");
  assert.match(md, /^## `\/thesis\/\[id\]` · 1$/m, "thesis routes must collapse to a template");
  assert.match(md, /Step 4 · 构建 `contract` · 视口 1280×800/, "export must carry context");
  assert.ok(md.includes("> 搜索框没有清除按钮") && md.includes("> 估值表切换卡顿"));
  assert.ok(!md.includes("记记记记"), "rejected notes must not be stored");
}

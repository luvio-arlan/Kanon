import assert from "node:assert/strict";
import { checkUxInvariants } from "./gates-ux.mjs";

const run = (files) => {
  const errors = [];
  checkUxInvariants(files, errors);
  return errors;
};

assert.equal(
  run({
    "apps/web/src/a.tsx": `const t = formatOdds(v.riskRewardRatio);\nexport const A = () => <Input aria-label="代码" placeholder="代码" />;\nconst W = () => <div className="kanon-scroll-thin kanon-scroll-x overflow-x-auto" />;\nconst S = () => <Sheet title="账本" />;`,
    "apps/web/src/features/thesis/quote.tsx": "const { changePct } = effectiveQuoteBasis(q);",
    "packages/core/src/math/x.ts": `const p = n === 0 ? null : 1;\nconst q = (capex ?? 100) <= 20;`,
  }).length,
  0,
);

for (const [file, bad, rule] of [
  [
    "packages/ai/src/agent/legacy.ts",
    "const pct = q.preMarketChangePct ?? 0;",
    "ux-consistent-quote-basis",
  ],
  [
    "apps/web/src/features/thesis/quote.tsx",
    "const summary = [q.effectivePrice, q.regularChangePct];",
    "ux-consistent-quote-basis",
  ],
  [
    "apps/web/src/shared/components/quotes.tsx",
    "const { postMarketChangePct } = quote;",
    "ux-consistent-quote-basis",
  ],
  [
    "apps/web/src/b.tsx",
    ["const t = r.riskRewardRatio !== null ? `$", "{r.riskRewardRatio.toFixed(1)}×` : x;"].join(""),
    "ux-single-odds-format",
  ],
  ["apps/web/src/b.tsx", `const t = rr ?? "∞";`, "ux-single-odds-format"],
  [
    "apps/web/src/b.tsx",
    `export const B = () => <Input placeholder="例如：数据中心营收" />;`,
    "ux-input-accessible-name",
  ],
  [
    "apps/web/src/b.tsx",
    `export const B = () => <textarea value={v} />;`,
    "ux-input-accessible-name",
  ],
  [
    "packages/core/src/math/y.ts",
    "const pct = rows.length === 0 ? 100 : 50;",
    "ux-missing-is-not-full",
  ],
  ["packages/core/src/math/y.ts", "const pct = ratio(a, b) ?? 100;", "ux-missing-is-not-full"],
  [
    "apps/web/src/b.tsx",
    `export const B = () => <div className="kanon-scroll-thin overflow-x-auto"><table /></div>;`,
    "ux-scroll-x-affordance",
  ],
  [
    "apps/web/src/b.tsx",
    `export const B = () => <button type="button" title="删除">x</button>;`,
    "ux-no-title-tooltip",
  ],
  [
    "apps/web/src/features/x/c.tsx",
    "const d = new Date().toISOString().slice(0, 10);",
    "ux-local-day",
  ],
  [
    "apps/web/src/features/x/e.tsx",
    "const label = `$${price.toFixed(1)}`;",
    "ux-single-money-format",
  ],
  [
    "apps/web/src/features/x/e2.tsx",
    `const cell = <div>$\{price.toFixed(1)}</div>;`,
    "ux-single-money-format",
  ],
  [
    "apps/web/src/features/x/e3.tsx",
    "const label = `目标 $${price.toFixed(1)}`;",
    "ux-single-money-format",
  ],
  [
    "apps/web/src/features/x/f.tsx",
    `export const F = () => <p className="text-[15px]">x</p>;`,
    "ux-type-scale",
  ],
  [
    "apps/web/src/features/x/d.tsx",
    "export const D = () => <span>{r.cagrPct.toFixed(1)}%</span>;",
    "ux-single-pct-format",
  ],
  [
    "apps/web/src/b.tsx",
    `export const B = () => <div className="transition-all duration-150" />;`,
    "ux-no-transition-all",
  ],
  [
    "packages/ui/src/components/data-display/m.tsx",
    `export const M = () => <p className="m-0 text-xs">x</p>;`,
    "ux-no-margin-reset",
  ],
  [
    "packages/ui/src/components/forms/n.tsx",
    `const cls = "rounded-badge bg-surface shadow-pill-active";`,
    "ux-dark-selection",
  ],
  [
    "packages/ai/src/agent/n.ts",
    "const line = `目标价 $${r.baseTargetAtReview}`;",
    "ux-price-in-own-currency",
  ],
  ["packages/core/src/math/s.ts", "const r = a.riskRewardRatio ?? 99;", "ux-explicit-infinity"],
  [
    "packages/core/src/db/repositories/x.ts",
    "if (Math.random() < 0.05) await pruneCache(db);",
    "reliability-no-request-cleanup",
  ],
  ["apps/web/src/features/x/s.ts", "const v = rr === null ? 99 : rr;", "ux-explicit-infinity"],
  [
    "apps/web/src/shared/lib/f.ts",
    "const s = AbortSignal.any([a, b]);",
    "ux-feature-detect-abort-any",
  ],
  [
    "apps/web/src/features/x/g.ts",
    "toast.error(err instanceof Error ? err.message : '失败');",
    "ux-no-raw-error-message",
  ],
  [
    "apps/web/src/app/api/x/route.ts",
    "return jsonError(\n  err instanceof Error ? err.message : '失败',\n  400,\n  startedAt,\n);",
    "ux-no-raw-error-message",
  ],
  [
    "apps/web/src/app/api/x/route.ts",
    'return jsonError("Invalid import request", 400, startedAt);',
    "ux-chinese-api-error",
  ],
]) {
  const errors = run({ [file]: bad });
  assert.ok(
    errors.some((e) => e.includes(rule)),
    `expected ${rule} for: ${bad}`,
  );
}

assert.equal(
  run({
    "apps/web/src/shared/lib/network/abort-signals.ts": "return AbortSignal.any(live);",
    "apps/web/src/app/api/y/route.ts":
      'return jsonError("请求参数无效。", 400, startedAt, "INVALID_INPUT");\nlog({ message: err instanceof Error ? err.message : String(err) });\nif (err instanceof DomainError) return jsonError(err.message, err.status, startedAt);',
  }).length,
  0,
);

assert.equal(
  run({ "packages/core/src/math/z.ts": "// @kanon-score-prior\nconst prior = ratio(a, b) ?? 100;" })
    .length,
  0,
);
for (const [bad, rule] of [
  [
    '<Tooltip content="原因"><Button disabled={busy}>识别</Button></Tooltip>',
    "ux-disabled-tooltip",
  ],
  ['<Input aria-label="股数" type="number" />', "ux-wheel-number"],
  ['<Input aria-label="理由" onKeyDown={e=>{if(e.key === "Enter") save()}} />', "ux-ime-enter"],
  ["<script dangerouslySetInnerHTML={{__html: code}} />", "ux-inline-script-nonce"],
]) {
  assert.ok(
    run({ "apps/web/src/app/global-error.tsx": bad }).some((e) => e.includes(rule)),
    rule,
  );
}

assert.ok(
  run({
    "apps/web/src/features/valuation/x.tsx": '<div className="grid md:grid-cols-2" />',
  }).some((e) => e.includes("ux-container-breakpoints")),
);
assert.equal(
  run({
    "apps/web/src/features/valuation/x.tsx": '<div className="grid @3xl:grid-cols-2" />',
    "apps/web/src/features/cockpit/x.tsx": '<div className="grid md:grid-cols-2" />',
  }).length,
  0,
);

for (const bad of [
  "startTransition(() => addTransitionType('slide'));",
  "document.startViewTransition(() => swap());",
  'const V = () => <ViewTransition name="x"><p /></ViewTransition>;',
]) {
  assert.ok(run({ "apps/web/src/a.tsx": bad }).some((e) => e.includes("one-room-motion")));
  assert.equal(run({ "packages/ui/src/lib/room-motion.tsx": bad }).length, 0);
}

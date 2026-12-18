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
    "packages/core/src/math/x.ts": `const p = n === 0 ? null : 1;\nconst q = (capex ?? 100) <= 20;`,
  }).length,
  0,
);

for (const [file, bad, rule] of [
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
]) {
  const errors = run({ [file]: bad });
  assert.ok(
    errors.some((e) => e.includes(rule)),
    `expected ${rule} for: ${bad}`,
  );
}

assert.equal(
  run({ "packages/core/src/math/z.ts": "// @kanon-score-prior\nconst prior = ratio(a, b) ?? 100;" })
    .length,
  0,
);

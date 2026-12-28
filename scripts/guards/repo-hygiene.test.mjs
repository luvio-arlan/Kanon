import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { checkDocsEntryParity } from "./repo-hygiene.mjs";

function repoWith(files) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "kanon-docs-parity-"));
  for (const [file, content] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
    fs.writeFileSync(path.join(root, file), content);
  }
  return root;
}

function parityErrors(files) {
  const root = repoWith({
    "package.json": JSON.stringify({ scripts: { check: "true" } }),
    ...files,
  });
  const errors = [];
  checkDocsEntryParity(root, errors);
  fs.rmSync(root, { recursive: true, force: true });
  return errors.map(String);
}

test("package guides fail on broken links and unknown commands", () => {
  const errors = parityErrors({
    "AGENTS.md": "[core](packages/core/AGENTS.md)",
    "packages/core/AGENTS.md": "[gone](../../docs/gone.md)\nRun `pnpm vanish`.",
  });
  assert.equal(errors.length, 2);
  assert.ok(errors.every((e) => e.includes("packages/core/AGENTS.md")));
});

test("links resolve from the folder that holds the guide", () => {
  assert.deepEqual(
    parityErrors({
      "AGENTS.md": "[rules](.rules/a.md) and `pnpm check`",
      ".rules/a.md": "",
      "packages/ui/AGENTS.md": "[rules](../../.rules/a.md)",
    }),
    [],
  );
});

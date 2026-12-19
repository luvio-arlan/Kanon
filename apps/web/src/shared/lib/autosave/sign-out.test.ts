import assert from "node:assert/strict";
import test from "node:test";
import { flushBeforeSignOut, registerDraftSave } from "./sign-out";

test("sign out waits for pending edits and stops on failed saves until they are resolved", async () => {
  const order: string[] = [];
  const release = registerDraftSave(async () => {
    await Promise.resolve();
    order.push("saved");
    return true;
  });
  const failed = registerDraftSave(async () => false);
  assert.equal(await flushBeforeSignOut(), false);
  assert.deepEqual(order, ["saved"]);
  failed();
  assert.equal(await flushBeforeSignOut(), true);
  release();
});

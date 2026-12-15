import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { isValuationDraft } from "./valuation-draft-helpers";

const BASE_DRAFT = {
  currentPrice: 120,
  horizonYears: 3,
  driverInputs: {},
  cases: {
    bear: { eps: 5, peMultiple: 15, probability: 0.25 },
    base: { eps: 8, peMultiple: 22, probability: 0.5 },
    bull: { eps: 11, peMultiple: 28, probability: 0.25 },
  },
};

describe("isValuationDraft", () => {
  it("accepts pe, ev_fcf, and sotp model modes", () => {
    assert.equal(isValuationDraft({ ...BASE_DRAFT, modelMode: "pe" }), true);
    assert.equal(isValuationDraft({ ...BASE_DRAFT, modelMode: "ev_fcf" }), true);
    assert.equal(isValuationDraft({ ...BASE_DRAFT, modelMode: "sotp" }), true);
  });

  it("rejects unknown model modes and malformed drafts", () => {
    assert.equal(isValuationDraft({ ...BASE_DRAFT, modelMode: "unknown" }), false);
    assert.equal(isValuationDraft({ ...BASE_DRAFT, currentPrice: 0, modelMode: "sotp" }), false);
    assert.equal(isValuationDraft(null), false);
  });
});

// Where a client's onboarding stands, skipped steps included:  node --test src/lib/onboarding.test.ts
import { test } from "node:test";
import assert from "node:assert/strict";
import { currentStep, isSkippable, stepsDone, stepsSkipped, waitingOn, type OnboardingFacts } from "./onboarding.ts";

type Progress = NonNullable<OnboardingFacts["progress"]>;
const progress: Progress = { questions_done_at: null, references_done_at: null, brand_done_at: null, completed_at: null, invoice_skipped_at: null, contract_skipped_at: null };
const at = "2026-12-21T12:00:00.000Z";
// Infos and pack done; no invoice, no contract, no link yet.
const facts = (over: Partial<OnboardingFacts> = {}, p: Partial<Progress> = {}): OnboardingFacts => ({
  hasInfos: true,
  packId: "pack",
  invoice: null,
  contract: null,
  invite: null,
  hasAccount: false,
  progress: { ...progress, ...p },
  ...over,
});

test("only the invoice and the contract can be skipped", () => {
  assert.deepEqual(["infos", "pack", "invoice", "contract", "link", "questions"].filter(isSkippable), ["invoice", "contract"]);
});

test("without skipping, the file waits on the invoice", () => {
  assert.equal(currentStep(facts()), "invoice");
  assert.deepEqual(stepsSkipped(facts()), { invoice: false, contract: false });
});

test("a skipped invoice counts as done: the file moves on to the contract", () => {
  const f = facts({}, { invoice_skipped_at: at });
  assert.equal(stepsDone(f).invoice, true);
  assert.equal(stepsSkipped(f).invoice, true);
  assert.equal(currentStep(f), "contract");
});

test("both skipped: straight to the link, still the seller's turn", () => {
  const f = facts({}, { invoice_skipped_at: at, contract_skipped_at: at });
  assert.equal(currentStep(f), "link");
  assert.equal(waitingOn(f), "seller");
});

test("both skipped and the link sent: the client's turn (it used to stay stuck on the invoice)", () => {
  const invite = { sent_at: at, opened_at: null, used_at: null, expires_at: "2027-01-04T12:00:00.000Z", revoked_at: null };
  assert.equal(waitingOn(facts({ invite })), "seller");
  assert.equal(waitingOn(facts({ invite }, { invoice_skipped_at: at, contract_skipped_at: at })), "client");
});

test("done later: no longer shown as skipped, still done", () => {
  const f = facts({ invoice: { status: "issued" }, contract: { status: "awaiting_signature" } }, { invoice_skipped_at: at, contract_skipped_at: at });
  assert.deepEqual(stepsSkipped(f), { invoice: false, contract: false });
  assert.equal(stepsDone(f).invoice && stepsDone(f).contract, true);
});

test("a void invoice after a skip: the step stays skipped, not undone", () => {
  const f = facts({ invoice: { status: "void" } }, { invoice_skipped_at: at });
  assert.equal(stepsSkipped(f).invoice, true);
  assert.equal(stepsDone(f).invoice, true);
});

test("no onboarding row: nothing skipped", () => {
  assert.deepEqual(stepsSkipped(facts({ progress: null })), { invoice: false, contract: false });
});

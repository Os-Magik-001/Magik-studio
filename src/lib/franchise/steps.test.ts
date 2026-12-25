import assert from "node:assert/strict";
import { test } from "node:test";
import { STEPS, nextFor, progress, slugOf, stepsDone, type Facts } from "./steps.ts";

const NONE: Facts = { contact: false, contractFile: false, signed: false, online: false, linkSent: false, linkMade: false, linkUsed: false, managers: 0, business: false, packs: 0, payments: false, paymentsLater: false, people: 0, teamLater: false };
const ALL: Facts = { contact: true, contractFile: true, signed: true, online: true, linkSent: true, linkMade: true, linkUsed: true, managers: 1, business: true, packs: 3, payments: true, paymentsLater: false, people: 4, teamLater: false };

test("a new franchise starts with its file, a finished one is ready to launch", () => {
  assert.deepEqual([progress(NONE).next, progress(NONE).waiting, progress(NONE).count], ["file", "house", 0]);
  const p = progress(ALL);
  assert.deepEqual([p.next, p.waiting, p.ready, p.count], [null, null, true, STEPS.length]);
});

test("the franchise is told its own next step while the first studio still has some", () => {
  const f = { ...ALL, online: false, business: false };
  assert.equal(progress(f).next, "address");
  assert.equal(nextFor(f, "franchise"), "business");
  assert.equal(nextFor(ALL, "franchise"), null);
  // No contract to sign yet: the rest first, and the signature when only it is left.
  const early = { ...ALL, contractFile: false, signed: false };
  assert.equal(nextFor({ ...early, business: false }, "franchise"), "business");
  assert.equal(nextFor(early, "franchise"), "sign");
  assert.equal(nextFor({ ...ALL, signed: false, business: false }, "franchise"), "sign");
});

test("a studio that already has its manager needs no link, until one is made", () => {
  const f = { ...NONE, managers: 1 };
  assert.deepEqual([stepsDone(f).link, stepsDone(f).account], [true, true]);
  const made = { ...f, linkMade: true };
  assert.deepEqual([stepsDone(made).link, stepsDone(made).account], [false, false]);
  assert.equal(stepsDone({ ...made, linkUsed: true }).account, true);
});

test("a contract signed on paper needs no file, and two steps can wait", () => {
  assert.equal(stepsDone({ ...NONE, signed: true }).contract, true);
  assert.equal(stepsDone({ ...NONE, contractFile: true }).sign, false);
  assert.equal(progress({ ...ALL, payments: false, people: 1 }).next, "payments");
  assert.equal(progress({ ...ALL, payments: false, people: 1, paymentsLater: true, teamLater: true }).ready, true);
});

test("a short name from a name", () => {
  assert.equal(slugOf("Two Fennec Montréal"), "two-fennec-montreal");
  assert.equal(slugOf("  L'Été & Cie. "), "l-ete-cie");
  assert.ok(slugOf("a".repeat(39) + " b").length <= 40);
  assert.equal(slugOf("!!!"), "");
});

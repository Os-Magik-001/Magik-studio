import assert from "node:assert/strict";
import { test } from "node:test";
import { lastMonths, monthsToClose, ofMonth, readShare, sayMoney, sayShare, shareOf, stateOf } from "./share.ts";

test("the share, to the cent", () => {
  assert.equal(shareOf(100_000, 30), 30_000);
  assert.equal(shareOf(33_333, 30), 10_000);
  assert.equal(shareOf(-5_000, 30), 0);
});

test("an amount without empty cents", () => {
  assert.deepEqual([sayMoney(530_000, "CAD", "en"), sayMoney(410_461, "CAD", "en")], ["$5,300", "$4,104.61"]);
  assert.equal(sayMoney(530_000, "CAD", "fr").replace(/\s/g, " "), "5 300 $");
  assert.equal(sayMoney(0, "CAD", "fr").replace(/\s/g, " "), "0 $");
});

test("a share as typed", () => {
  assert.deepEqual(["30", "27,5", " 30 % ", "0", "100"].map(readShare), [30, 27.5, 30, 0, 100]);
  assert.deepEqual(["", "abc", "-1", "101"].map(readShare), [null, null, null, null]);
  assert.equal(sayShare(30, "en"), "30%");
  assert.equal(sayShare(27.5, "fr"), "27,5\u00a0%");
});

test("where a statement stands", () => {
  const s = { paid_at: null, sent_at: null, due_on: "2027-01-15" };
  assert.equal(stateOf(s, "2027-01-15"), "due");
  assert.equal(stateOf(s, "2027-01-16"), "late");
  assert.equal(stateOf({ ...s, sent_at: "2027-01-16T10:00:00Z" }, "2027-01-20"), "sent");
  assert.equal(stateOf({ ...s, sent_at: "2027-01-16T10:00:00Z", paid_at: "2027-01-18T10:00:00Z" }, "2027-01-20"), "paid");
});

test("the months still to close", () => {
  assert.deepEqual(monthsToClose(null, null, "2026-12-25"), []);
  // The month it starts in isn't over.
  assert.deepEqual(monthsToClose("2026-12-10", null, "2026-12-25"), []);
  assert.deepEqual(monthsToClose("2026-12-10", null, "2027-01-01"), ["2026-12-01"]);
  assert.deepEqual(monthsToClose("2026-10-15", "2026-10-01", "2027-01-03"), ["2026-11-01", "2026-12-01"]);
  assert.deepEqual(monthsToClose("2026-10-15", "2026-12-01", "2027-01-03"), []);
  assert.equal(monthsToClose("2020-01-01", null, "2027-01-03").length, 25);
});

test("the last months, oldest first", () => {
  assert.deepEqual(lastMonths("2027-01-03", 3), ["2026-11-01", "2026-12-01", "2027-01-01"]);
});

test("the month, in a sentence", () => {
  assert.deepEqual([ofMonth("2026-10-01", "fr"), ofMonth("2026-03-01", "fr"), ofMonth("2026-08-01", "fr"), ofMonth("2026-10-01", "en")], ["d'octobre", "de mars", "d'août", "for October"]);
});

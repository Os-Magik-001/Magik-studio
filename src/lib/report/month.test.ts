// The monthly report's calendar and goals:  node --test "src/lib/report/*.test.ts"

import assert from "node:assert/strict";
import { test } from "node:test";
import { isMonth, monthOf, monthTitle, monthWord, openingMonth, shiftMonth } from "./month.ts";

test("a month that ended is compared with the whole month before", () => {
  const m = monthOf("2026-11", "2026-12-23")!;
  assert.deepEqual([m.from, m.to, m.days, m.running], ["2026-11-01", "2026-11-30", 30, false]);
  assert.deepEqual(m.before, { key: "2026-10", from: "2026-10-01", to: "2026-10-31", days: 31 });
});

test("the month that is running stops at yesterday, against the same days before", () => {
  const m = monthOf("2026-12", "2026-12-23")!;
  assert.deepEqual([m.from, m.to, m.days, m.length, m.running], ["2026-12-01", "2026-12-22", 22, 31, true]);
  assert.deepEqual(m.before, { key: "2026-11", from: "2026-11-01", to: "2026-11-22", days: 22 });
  // March 30: February has fewer days than have passed.
  assert.equal(monthOf("2026-03", "2026-03-31")!.before.to, "2026-02-28");
});

test("a month without a full day yet has no report", () => {
  assert.equal(monthOf("2026-12", "2026-12-01"), null);
  assert.equal(monthOf("2027-01", "2026-12-23"), null);
});

test("the first week opens on the month that just ended", () => {
  assert.equal(openingMonth("2027-01-03"), "2026-12");
  assert.equal(openingMonth("2027-01-08"), "2027-01");
  assert.equal(shiftMonth("2026-12", 1), "2027-01");
  assert.ok(isMonth("2026-12") && !isMonth("2026-13") && !isMonth("x"));
});

test("names in both languages", () => {
  assert.equal(monthTitle("2026-12", "fr"), "Décembre 2026");
  assert.equal(monthTitle("2026-12", "en"), "December 2026");
  assert.equal(monthWord("2026-08", "fr"), "août");
});

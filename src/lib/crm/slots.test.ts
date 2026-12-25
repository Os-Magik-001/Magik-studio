// A seller's bookable times:  node --test "src/lib/crm/*.test.ts"

import assert from "node:assert/strict";
import { test } from "node:test";
import { freeSlots, isFree, zonedDate, zonedTime } from "./slots.ts";
import { clock, dialable, minutesOf, readHours } from "./types.ts";

const WEEK = { mon: [540, 1020], tue: [540, 1020], wed: [540, 1020], thu: [540, 1020], fri: [540, 1020] } as const;
const base = (over: object = {}) => ({ hours: { ...WEEK } as never, timezone: "America/Toronto", minutes: 30, noticeHours: 0, daysAhead: 6, busy: [], now: Date.parse("2026-12-14T05:30:00Z"), ...over });
const iso = (t: number) => new Date(t).toISOString();

test("a time in a zone is the right instant, summer and winter", () => {
  assert.equal(iso(zonedTime("2026-12-14", 540, "America/Toronto")), "2026-12-14T14:00:00.000Z");
  assert.equal(iso(zonedTime("2026-07-14", 540, "America/Toronto")), "2026-07-14T13:00:00.000Z");
  assert.equal(iso(zonedTime("2026-12-14", 540, "Europe/Paris")), "2026-12-14T08:00:00.000Z");
  assert.equal(zonedDate(Date.parse("2026-12-14T03:00:00Z"), "America/Toronto"), "2026-12-13");
});

test("a working week gives 16 half-hour slots a day, weekdays only", () => {
  const days = freeSlots(base());
  // Now is Monday 00:30 in Toronto: Monday to Friday, then the next Monday is outside 6 days.
  assert.deepEqual(days.map((d) => d.date), ["2026-12-14", "2026-12-15", "2026-12-16", "2026-12-17", "2026-12-18"]);
  assert.ok(days.every((d) => d.slots.length === 16));
  assert.equal(iso(days[0].slots[0]), "2026-12-14T14:00:00.000Z");
  assert.equal(iso(days[0].slots.at(-1)!), "2026-12-14T21:30:00.000Z");
});

test("what is in the calendar, and what is too soon, is not offered", () => {
  const busy = [{ start: Date.parse("2026-12-14T15:00:00Z"), end: Date.parse("2026-12-14T16:00:00Z") }];
  const monday = freeSlots(base({ busy }))[0].slots.map(iso);
  assert.ok(!monday.includes("2026-12-14T15:00:00.000Z"));
  assert.ok(!monday.includes("2026-12-14T15:30:00.000Z"));
  assert.ok(monday.includes("2026-12-14T14:30:00.000Z"));
  assert.ok(monday.includes("2026-12-14T16:00:00.000Z"));
  // Noon in Toronto with four hours' notice: nothing before 16:00.
  const later = freeSlots(base({ now: Date.parse("2026-12-14T17:00:00Z"), noticeHours: 4 }))[0].slots.map(iso);
  assert.equal(later[0], "2026-12-14T21:00:00.000Z");
});

test("a slot is checked again when it is booked", () => {
  const start = Date.parse("2026-12-15T14:00:00Z");
  assert.equal(isFree(start, base()), true);
  assert.equal(isFree(start + 60_000, base()), false);
  assert.equal(isFree(start, base({ busy: [{ start, end: start + 1 }] })), false);
  assert.equal(isFree(Date.parse("2026-12-19T14:00:00Z"), base()), false);
});

test("the day the clocks change keeps its hours", () => {
  // March 8, 2026: clocks go forward in Toronto. 9:00 is still 9:00.
  const days = freeSlots(base({ hours: { sun: [540, 600] }, now: Date.parse("2026-03-07T12:00:00Z"), daysAhead: 2 }));
  assert.deepEqual(days.map((d) => d.slots.map(iso)), [["2026-03-08T13:00:00.000Z", "2026-03-08T13:30:00.000Z"]]);
});

test("nobody is offered Christmas or New Year's Day", () => {
  const dates = freeSlots(base({ now: Date.parse("2026-12-23T12:00:00Z"), daysAhead: 14 })).map((d) => d.date);
  assert.ok(dates.includes("2026-12-24") && !dates.includes("2026-12-25"));
  assert.ok(!dates.includes("2027-01-01") && dates.includes("2027-01-04"));
});

test("hours and phone numbers are read safely", () => {
  assert.deepEqual(readHours({ mon: [540, 1020], tue: [600, 590], wed: "x", sat: [0, 1440] }), { mon: [540, 1020], sat: [0, 1440] });
  assert.equal(clock(545), "09:05");
  assert.equal(minutesOf("17:30"), 1050);
  assert.equal(dialable("(514) 555-0142"), "+15145550142");
  assert.equal(dialable("555-0142"), "5550142");
  assert.equal(dialable("+1 514 555 0142"), "+15145550142");
  assert.equal(dialable("12"), null);
});

// Shoots clients book:  node --test "src/lib/shoots/*.test.ts"

import assert from "node:assert/strict";
import { test } from "node:test";
import { DEFAULT_SHOOT_CALENDAR, bookingNotice, bookingOpen, canCancel, isFreeShoot, lengthLabel, readShootCalendar, shootSlots, whenText, type ShootCalendar } from "./booking.ts";

const HOUR = 3_600_000;
// Monday Dec 14, 00:30 in Toronto.
const NOW = Date.parse("2026-12-14T05:30:00Z");
const cal = (over: Partial<ShootCalendar> = {}): ShootCalendar => ({ ...DEFAULT_SHOOT_CALENDAR, noticeHours: 0, daysAhead: 6, active: true, ...over });
const iso = (t: number) => new Date(t).toISOString();

test("a two-hour shoot can start every hour, and always ends inside the day", () => {
  const slots = shootSlots(cal(), [], NOW);
  const monday = slots.filter((s) => iso(s).startsWith("2026-12-14"));
  // 9:00 to 17:00 in Toronto: starts at 9, 10, ... 15 (15:00 ends at 17:00).
  assert.equal(monday.length, 7);
  assert.equal(iso(monday[0]), "2026-12-14T14:00:00.000Z");
  assert.equal(iso(monday.at(-1)!), "2026-12-14T20:00:00.000Z");
  // Weekdays only.
  assert.equal(new Set(slots.map((s) => iso(s).slice(0, 10))).size, 5);
});

test("another shoot or an event takes the hours it overlaps", () => {
  // A shoot from 11:00 to 13:00 in Toronto.
  const busy = [{ start: Date.parse("2026-12-14T16:00:00Z"), end: Date.parse("2026-12-14T18:00:00Z") }];
  const monday = shootSlots(cal(), busy, NOW).filter((s) => iso(s).startsWith("2026-12-14")).map(iso);
  // 9:00 (ends 11:00) is fine; 10:00 and 12:00 overlap it; 13:00 is fine again.
  assert.ok(monday.includes("2026-12-14T14:00:00.000Z"));
  assert.ok(!monday.includes("2026-12-14T15:00:00.000Z"));
  assert.ok(!monday.includes("2026-12-14T16:00:00.000Z"));
  assert.ok(!monday.includes("2026-12-14T17:00:00.000Z"));
  assert.ok(monday.includes("2026-12-14T18:00:00.000Z"));
});

test("the notice keeps the next hours closed, and a time is checked again at booking", () => {
  const slots = shootSlots(cal({ noticeHours: 48 }), [], NOW);
  assert.ok(slots.every((s) => s >= NOW + 48 * HOUR));
  assert.equal(iso(slots[0]), "2026-12-16T14:00:00.000Z");
  assert.ok(isFreeShoot(Date.parse("2026-12-16T14:00:00Z"), cal({ noticeHours: 48 }), [], NOW));
  // Too soon, off the hour, outside the hours, or taken: refused.
  assert.ok(!isFreeShoot(Date.parse("2026-12-15T14:00:00Z"), cal({ noticeHours: 48 }), [], NOW));
  assert.ok(!isFreeShoot(Date.parse("2026-12-16T14:30:00Z"), cal(), [], NOW));
  assert.ok(!isFreeShoot(Date.parse("2026-12-16T21:00:00Z"), cal(), [], NOW));
  assert.ok(!isFreeShoot(Date.parse("2026-12-16T14:00:00Z"), cal(), [{ start: Date.parse("2026-12-16T15:00:00Z"), end: Date.parse("2026-12-16T15:30:00Z") }], NOW));
  assert.ok(!isFreeShoot(Number.NaN, cal(), [], NOW));
});

test("a day too short for one shoot offers nothing", () => {
  const slots = shootSlots(cal({ minutes: 480, hours: { mon: [540, 960] } }), [], NOW);
  assert.equal(slots.length, 0);
});

test("a client can cancel until the videographer's notice", () => {
  const start = NOW + 50 * HOUR;
  assert.ok(canCancel(start, 48, NOW));
  assert.ok(!canCancel(start, 48, NOW + 3 * HOUR));
  assert.ok(canCancel(start, 0, start - 1));
});

test("a saved calendar is read back, bad hours dropped", () => {
  const read = readShootCalendar({ minutes: 180, hours: { mon: [540, 1020], tue: "x", sun: [600, 590] }, timezone: "America/Toronto", notice_hours: 24, days_ahead: 45, active: true });
  assert.deepEqual(read.hours, { mon: [540, 1020] });
  assert.equal(read.minutes, 180);
  assert.equal(read.noticeHours, 24);
  assert.equal(read.daysAhead, 45);
});

test("lengths read naturally in both languages", () => {
  assert.deepEqual(lengthLabel(60), { en: "1 hour", fr: "1 heure" });
  assert.deepEqual(lengthLabel(90), { en: "1 h 30", fr: "1 h 30" });
  assert.deepEqual(lengthLabel(240), { en: "4 hours", fr: "4 heures" });
});

test("the videographer reads who booked, when, which videos, where and the note", () => {
  const when = whenText(Date.parse("2027-01-05T15:00:00Z"), "America/Toronto", true);
  assert.match(when, /mardi 5 janvier/);
  assert.match(when, /10 h/);
  const fr = bookingNotice("booked", true, { client: "Vélo Rapide", when, titles: ["Reel 1", "Reel 2"], location: "123 rue Ontario", note: "Sonnez en arrière" });
  assert.equal(fr.title, `Tournage réservé par Vélo Rapide : ${when}`);
  assert.equal(fr.body, "2 vidéos : Reel 1 · Reel 2. Adresse : 123 rue Ontario. Note du client : Sonnez en arrière");
  const en = bookingNotice("booked", false, { client: "Vélo Rapide", when: "Tuesday", titles: ["Reel 1"], location: "123 rue Ontario" });
  assert.equal(en.title, "Vélo Rapide booked a shoot: Tuesday");
  assert.equal(en.body, "1 video: Reel 1. Address: 123 rue Ontario");
  const off = bookingNotice("cancelled", true, { client: "Vélo Rapide", when: "mardi", titles: ["Reel 1"] });
  assert.equal(off.title, "Tournage annulé par Vélo Rapide : mardi");
  assert.equal(off.body, "1 vidéo : Reel 1");
});

test("booking is open only in a studio with videographers and its Shoots app", () => {
  assert.ok(bookingOpen({ crew: true, hiddenApps: [] }));
  assert.ok(!bookingOpen({ crew: false, hiddenApps: [] }));
  assert.ok(!bookingOpen({ crew: true, hiddenApps: ["shoots"] }));
});

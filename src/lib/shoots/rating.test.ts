// The client's word on a shoot:  node --test "src/lib/shoots/*.test.ts"

import assert from "node:assert/strict";
import { test } from "node:test";
import { ratingNotice, shootsToRate, starNumber, summarize, type Rating } from "./rating.ts";

const HOUR = 3_600_000;
const NOW = Date.parse("2027-01-10T18:00:00Z");
const at = (h: number) => new Date(NOW + h * HOUR).toISOString();
const shoot = (h: number, over: object = {}) => ({ startsAt: at(h), endsAt: at(h + 2), videographerId: "alex", name: "Alex", title: "Reel 1", ...over });

test("a shoot is asked about once it is over, as one shoot for all its videos", () => {
  const list = shootsToRate([shoot(-3), shoot(-3, { title: "Reel 2" }), shoot(-3, { title: "Reel 3" })], [], NOW);
  assert.equal(list.length, 1);
  assert.deepEqual(list[0].titles, ["Reel 1", "Reel 2", "Reel 3"]);
  assert.ok(list[0].endsAt <= NOW);
});

test("the shoot under way comes with its end, the ones further off don't", () => {
  const list = shootsToRate([shoot(-1), shoot(48)], [], NOW);
  assert.equal(list.length, 1);
  assert.equal(list[0].endsAt, NOW + HOUR);
});

test("answered, too old or without a videographer: not asked", () => {
  // The same moment, written the way the database gives it back.
  assert.equal(shootsToRate([shoot(-3)], [{ videographerId: "alex", startsAt: at(-3).replace(".000Z", "+00:00") }], NOW).length, 0);
  assert.equal(shootsToRate([shoot(-24 * 15)], [], NOW).length, 0);
  assert.equal(shootsToRate([shoot(-3, { videographerId: null })], [], NOW).length, 0);
  // No end planned: two hours.
  assert.equal(shootsToRate([shoot(-1, { endsAt: null })], [], NOW)[0].endsAt, NOW + HOUR);
});

test("the latest shoot is asked about first", () => {
  assert.deepEqual(shootsToRate([shoot(-72), shoot(-3, { videographerId: "sam" })], [], NOW).map((s) => s.videographerId), ["sam", "alex"]);
});

const full = (over: Partial<Rating> = {}): Rating => ({ held: true, arrival: "on_time", attitude: 5, direction: 4, preparation: 5, overall: 5, ...over });

test("averages leave out the shoots that never took place", () => {
  const s = summarize([full(), full({ overall: 4, arrival: "late" }), { held: false, arrival: null, attitude: null, direction: null, preparation: null, overall: null }]);
  assert.equal(s?.count, 2);
  assert.equal(s?.overall, 4.5);
  assert.equal(s?.onTime, 0.5);
  assert.equal(summarize([]), null);
  assert.equal(starNumber(4.5, true), "4,5");
  assert.equal(starNumber(5, false), "5");
});

test("the managers read who, how many stars, on time or not, and the words", () => {
  const facts = { client: "Vélo Rapide", videographer: "Alex", when: "mardi 5 janvier, 10 h 00", rating: full(), comment: "Super" };
  assert.deepEqual(ratingNotice(true, facts), { title: "Vélo Rapide a noté Alex : 5/5", body: "À l'heure. mardi 5 janvier, 10 h 00. «\u00a0Super\u00a0»" });
  assert.equal(ratingNotice(false, { ...facts, comment: null }).title, "Vélo Rapide rated Alex: 5/5");
  assert.equal(ratingNotice(true, { ...facts, rating: { ...full(), held: false } }).title, "Tournage non fait, selon Vélo Rapide");
});

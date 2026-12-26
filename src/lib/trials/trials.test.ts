// The rules of trial reels:  node --test src/lib/trials/trials.test.ts
import assert from "node:assert/strict";
import { test } from "node:test";
import { problemOf, problemOfStatus } from "./problems.ts";
import { asHistory, captionFits, captionFrom, compare, grown, hoursOf, numbersDue, stageOf, viewsAt } from "./rules.ts";

const at = (s: string) => Date.parse(s);

test("the automatic mode's hours are the account's own, clocks changed or not", () => {
  const plan = { days: [1, 3, 5], post_time: "18:00:00" };
  // Friday Dec 25, 2026, noon in Montréal.
  const hours = hoursOf(plan, "America/Toronto", at("2026-12-25T17:00:00Z"));
  assert.deepEqual(hours, ["2026-12-25T23:00:00.000Z", "2026-12-28T23:00:00.000Z", "2026-12-30T23:00:00.000Z"]);
  // The clocks change on March 14, 2027: 6 pm stays 6 pm.
  assert.deepEqual(hoursOf({ days: [6, 0], post_time: "18:00" }, "America/Toronto", at("2027-03-12T17:00:00Z")), ["2027-03-13T23:00:00.000Z", "2027-03-14T22:00:00.000Z"]);
});

test("an hour that is nearly here, or past, is left out", () => {
  const plan = { days: [5], post_time: "18:00" };
  assert.deepEqual(hoursOf(plan, "America/Toronto", at("2026-12-25T22:50:00Z")), []);
  assert.deepEqual(hoursOf(plan, "America/Toronto", at("2026-12-25T23:01:00Z")), ["2027-01-01T23:00:00.000Z"]);
});

test("a caption is held to Instagram's limits", () => {
  assert.ok(captionFits("Trois vélos, trois prix #velo @atelier"));
  assert.ok(!captionFits("a".repeat(2201)));
  assert.ok(!captionFits(Array.from({ length: 31 }, (_, i) => `#mot${i}`).join(" ")));
  assert.ok(captionFits(Array.from({ length: 30 }, (_, i) => `#mot${i}`).join(" ")));
  assert.ok(!captionFits(Array.from({ length: 21 }, (_, i) => `@nom.${i}`).join(" ")));
  // An email isn't a name.
  assert.ok(captionFits(Array.from({ length: 25 }, () => "a@b.ca").join(" ")));
});

test("the first caption comes from the script's opening, never a speaker's name", () => {
  assert.equal(captionFrom([{ on_screen: "4 h", voice: "" }, { on_screen: "", voice: "Léa: Montréal dort. Pas nous." }], "Titre"), "Montréal dort. Pas nous.");
  assert.equal(captionFrom([{ on_screen: "Une tasse en « 5 gestes »" }], "Titre"), "Une tasse en 5 gestes");
  assert.equal(captionFrom([], "Le croissant de 4 h"), "Le croissant de 4 h");
});

test("a trial runs for three days, unless it is shared before", () => {
  const posted = { status: "posted", posted_at: "2026-12-22T12:00:00Z", shared_at: null };
  assert.equal(stageOf(posted, at("2026-12-25T11:00:00Z")), "running");
  assert.equal(stageOf(posted, at("2026-12-25T13:00:00Z")), "done");
  assert.equal(stageOf({ ...posted, shared_at: "2026-12-23T00:00:00Z" }, at("2026-12-23T01:00:00Z")), "done");
  assert.equal(stageOf({ status: "planned", posted_at: null, shared_at: null }, 0), "planned");
});

test("numbers are read often at first, then once a day, then no more", () => {
  const posted = "2026-12-01T00:00:00Z";
  const h = (n: number) => at(posted) + n * 3_600_000;
  const iso = (n: number) => new Date(h(n)).toISOString();
  assert.ok(!numbersDue(posted, null, h(0.5)));
  assert.ok(numbersDue(posted, null, h(1.1)));
  assert.ok(!numbersDue(posted, iso(10), h(11)));
  assert.ok(numbersDue(posted, iso(10), h(13)));
  assert.ok(!numbersDue(posted, iso(100), h(110)));
  assert.ok(numbersDue(posted, iso(100), h(124)));
  assert.ok(!numbersDue(posted, iso(740), h(780)));
});

test("two starts are compared at the same age", () => {
  assert.equal(viewsAt([{ h: 10, v: 100 }, { h: 20, v: 300 }], 15), 200);
  assert.equal(viewsAt([{ h: 10, v: 100 }], 5), 50);
  assert.equal(viewsAt([], 5), 0);
  // B has more views only because it is older.
  const a = { id: "a", history: [{ h: 12, v: 400 }, { h: 26, v: 900 }] };
  const b = { id: "b", history: [{ h: 12, v: 200 }, { h: 26, v: 400 }, { h: 60, v: 1500 }] };
  assert.deepEqual(compare([a, b]), { state: "winner", id: "a", hours: 26, times: 2.25 });
});

test("no winner too early, too close, or on a handful of views", () => {
  assert.equal(compare([{ id: "a", history: [] }]), null);
  assert.deepEqual(compare([{ id: "a", history: [{ h: 3, v: 900 }] }, { id: "b", history: [{ h: 3, v: 10 }] }]), { state: "early", hours: 3 });
  assert.deepEqual(compare([{ id: "a", history: [{ h: 30, v: 1000 }] }, { id: "b", history: [{ h: 30, v: 950 }] }]), { state: "close", hours: 30 });
  assert.deepEqual(compare([{ id: "a", history: [{ h: 30, v: 12 }] }, { id: "b", history: [{ h: 30, v: 2 }] }]), { state: "close", hours: 30 });
});

test("readings add up, and what isn't one is dropped", () => {
  assert.deepEqual(grown([{ h: 1, v: 5 }, { h: 4, v: 20 }], 4.2, 25), [{ h: 1, v: 5 }, { h: 4.2, v: 25 }]);
  assert.deepEqual(asHistory([{ h: 4, v: 2 }, null, { h: "x" }, { h: 1, v: 1 }]), [{ h: 1, v: 1 }, { h: 4, v: 2 }]);
  assert.deepEqual(asHistory({}), []);
});

test("Instagram's refusals lead to the right next step", () => {
  assert.deepEqual(problemOf({ code: 100, message: "The instagram account does not meet the trial reel follower requirement to create trial reels" }), { problem: "followers", next: "stop" });
  assert.deepEqual(problemOf({ code: 36, error_user_title: "Trial Reel Not Enough Followers:" }), { problem: "followers", next: "stop" });
  assert.deepEqual(problemOf({ code: 9, message: "You reached maximum number of trial reels that is allowed to be published by Content Publishing API." }), { problem: "limit", next: "tomorrow" });
  assert.deepEqual(problemOf({ code: 9, error_subcode: 2207042 }), { problem: "limit", next: "tomorrow" });
  assert.deepEqual(problemOf({ code: 190, message: "Error validating access token: Session has expired" }), { problem: "signin", next: "stop" });
  assert.deepEqual(problemOf({ code: 10, message: "Application does not have permission for this action" }), { problem: "permission", next: "stop" });
  assert.deepEqual(problemOf({ code: 200 }), { problem: "permission", next: "stop" });
  assert.deepEqual(problemOf({ code: 24, error_subcode: 2207006 }), { problem: "meta", next: "soon" });
  assert.deepEqual(problemOf({ code: 4 }), { problem: "meta", next: "soon" });
  assert.deepEqual(problemOf(undefined, 503), { problem: "meta", next: "soon" });
  assert.deepEqual(problemOf({ code: 100, message: "Invalid parameter" }), { problem: "meta", next: "stop" });
  assert.deepEqual(problemOfStatus("Error: Media upload has failed with error code 2207026"), { problem: "video", next: "stop" });
  assert.deepEqual(problemOfStatus("Error: 2207053"), { problem: "meta", next: "soon" });
  assert.deepEqual(problemOfStatus(null), { problem: "meta", next: "soon" });
});

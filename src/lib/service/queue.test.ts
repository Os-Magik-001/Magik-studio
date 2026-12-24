import { test } from "node:test";
import assert from "node:assert/strict";
import { byNeed, isLate, slotsToAsk, whyCall, type Facts, type Why } from "./queue.ts";

const NOW = Date.parse("2026-12-16T15:00:00Z");
const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const ago = (ms: number) => new Date(NOW - ms).toISOString();
const facts = (more: Partial<Facts> = {}): Facts => ({ createdAt: ago(5 * DAY), request: null, missed: null, question: null, lastTalk: null, rating: null, nextShoot: null, approvalSince: null, setupSince: null, invoiceDue: null, firstDelivered: null, ...more });
const why = (more: Partial<Facts>) => whyCall(facts(more), NOW);

test("a client who asked waits now, from when they asked", () => {
  assert.deepEqual(why({ request: { source: "client", callAt: null, createdAt: ago(HOUR) } }), { reason: "asked", section: "now", at: ago(HOUR) });
  assert.deepEqual(why({ missed: ago(HOUR) }), { reason: "missed", section: "now", at: ago(HOUR) });
});

test("a planned call waits for its time, then is due", () => {
  assert.equal(why({ request: { source: "team", callAt: ago(-3 * HOUR), createdAt: ago(DAY) } })?.section, "planned");
  assert.deepEqual(why({ request: { source: "team", callAt: ago(-5 * 60_000), createdAt: ago(DAY) } }), { reason: "promised", section: "now", at: ago(-5 * 60_000) });
});

test("a question goes before a call planned later, not before one that is due", () => {
  const question = ago(2 * HOUR);
  assert.equal(why({ question, request: { source: "team", callAt: ago(-DAY), createdAt: ago(DAY) } })?.reason, "question");
  assert.equal(why({ question, request: { source: "client", callAt: null, createdAt: ago(HOUR) } })?.reason, "asked");
  assert.equal(why({ question, missed: ago(HOUR) })?.reason, "missed");
});

test("each reason to call by ourselves, the most important first", () => {
  assert.equal(why({ rating: { at: ago(DAY), overall: 2, arrival: "on_time" }, approvalSince: ago(5 * DAY) })?.reason, "unhappy");
  assert.equal(why({ rating: { at: ago(DAY), overall: 5, arrival: "very_late" } })?.reason, "unhappy");
  assert.equal(why({ rating: { at: ago(DAY), overall: 5, arrival: "on_time" } }), null);
  assert.equal(why({ nextShoot: ago(-DAY) })?.reason, "shoot");
  assert.equal(why({ nextShoot: ago(-5 * DAY) }), null);
  assert.equal(why({ approvalSince: ago(4 * DAY) })?.reason, "approval");
  assert.equal(why({ approvalSince: ago(2 * DAY) }), null);
  assert.equal(why({ setupSince: ago(4 * DAY) })?.reason, "setup");
  assert.equal(why({ invoiceDue: ago(3 * DAY) })?.reason, "invoice");
  assert.equal(why({ firstDelivered: ago(2 * DAY) })?.reason, "delivered");
  assert.equal(why({ firstDelivered: ago(20 * DAY) }), null);
});

test("a talk settles what came before it, not what comes after", () => {
  assert.equal(why({ rating: { at: ago(2 * DAY), overall: 1, arrival: null }, lastTalk: ago(DAY) }), null);
  assert.equal(why({ rating: { at: ago(DAY), overall: 1, arrival: null }, lastTalk: ago(2 * DAY) })?.reason, "unhappy");
});

test("a month without a word is a reason of its own", () => {
  assert.equal(why({ createdAt: ago(40 * DAY) })?.reason, "quiet");
  assert.equal(why({ createdAt: ago(40 * DAY), lastTalk: ago(10 * DAY) }), null);
  assert.equal(why({ createdAt: ago(90 * DAY), lastTalk: ago(31 * DAY) })?.reason, "quiet");
  assert.equal(why({ createdAt: ago(10 * DAY) }), null);
});

test("who waits the longest comes first, then the planned, then the rest", () => {
  const row = (reason: Why["reason"], section: Why["section"], at: string): Why => ({ reason, section, at });
  const list = [row("quiet", "hello", ago(9 * DAY)), row("unhappy", "hello", ago(DAY)), row("promised", "planned", ago(-HOUR)), row("asked", "now", ago(HOUR)), row("missed", "now", ago(3 * HOUR))];
  assert.deepEqual([...list].sort(byNeed).map((x) => x.reason), ["missed", "asked", "promised", "unhappy", "quiet"]);
  assert.equal(isLate(row("asked", "now", ago(5 * HOUR)), NOW), true);
  assert.equal(isLate(row("quiet", "hello", ago(5 * DAY)), NOW), false);
});

test("the times a client can ask for are on working days", () => {
  // A Wednesday morning, then a Friday evening.
  assert.deepEqual(slotsToAsk(new Date(2026, 11, 16, 9, 0)).map((s) => [s.at.getDate(), s.at.getHours(), s.day]), [[16, 13, "today"], [17, 9, "tomorrow"], [17, 13, "tomorrow"], [18, 9, "later"], [18, 13, "later"]]);
  assert.deepEqual(slotsToAsk(new Date(2026, 11, 18, 19, 0)).map((s) => s.at.getDate()), [21, 21, 22, 22]);
  // Nobody is called on Christmas, nor on the weekend after it.
  assert.deepEqual(slotsToAsk(new Date(2026, 11, 24, 19, 0)).map((s) => s.at.getDate()), [28, 28, 29, 29]);
});

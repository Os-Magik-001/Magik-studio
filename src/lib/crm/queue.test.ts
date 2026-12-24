// Whom to call, in what order:  node --test "src/lib/crm/*.test.ts"
import assert from "node:assert/strict";
import { test } from "node:test";
import { callQueue, type Waiting } from "./queue.ts";

const NOW = Date.parse("2026-12-23T15:00:00Z");
const ago = (hours: number) => new Date(NOW - hours * 3_600_000).toISOString();
const c = (id: string, over: Partial<Waiting> = {}): Waiting => ({ id, status: "new", ownerId: null, followUpAt: null, lastContactAt: null, createdAt: ago(100), source: "manual", ...over });
const run = (contacts: Waiting[], forms: [string, string][] = []) => callQueue(contacts, new Map(forms), "me", NOW);

test("the newest leads first, then the call-backs, then older Meta leads, then the rest", () => {
  const { queue } = run(
    [c("old", { createdAt: ago(300) }), c("meta-old", { source: "meta_ads", createdAt: ago(80) }), c("meta-older", { source: "meta_ads", createdAt: ago(200) }), c("back", { status: "contacted", followUpAt: ago(2), lastContactAt: ago(40) }), c("hot", { source: "meta_ads", createdAt: ago(3) }), c("hotter", { source: "meta_ads", createdAt: ago(0.2) })],
    [["hot", ago(3)], ["hotter", ago(0.2)], ["meta-old", ago(80)], ["meta-older", ago(200)]],
  );
  assert.deepEqual(queue.map((q) => q.id), ["hotter", "hot", "back", "meta-old", "meta-older", "old"]);
  assert.deepEqual(queue.map((q) => q.section), ["hot", "hot", "due", "meta", "meta", "other"]);
  assert.equal(queue[2].late, true);
});

test("someone else's contacts and closed deals are left out", () => {
  const { queue } = run([c("theirs", { ownerId: "sam" }), c("mine", { ownerId: "me" }), c("won", { status: "won" }), c("lost", { status: "lost" }), c("quoted", { status: "quote" })]);
  assert.deepEqual(queue.map((q) => q.id), ["mine"]);
});

test("a call-back for another day waits", () => {
  const { queue, later } = run([c("later", { status: "contacted", followUpAt: ago(-48), lastContactAt: ago(5) }), c("tonight", { status: "contacted", followUpAt: ago(-6), lastContactAt: ago(5) }), c("planned", { followUpAt: ago(-30) })], [["planned", ago(1)]]);
  assert.deepEqual(queue.map((q) => q.id), ["tonight"]);
  assert.equal(queue[0].late, false);
  assert.equal(later, 2);
});

test("someone already called who sends a new form comes back to the top", () => {
  const { queue } = run([c("again", { status: "contacted", followUpAt: ago(-72), lastContactAt: ago(200), createdAt: ago(400) })], [["again", ago(1)]]);
  assert.deepEqual(queue, [{ id: "again", section: "hot", meta: true, at: ago(1), late: false }]);
});

test("a form older than the last call doesn't bring them back", () => {
  const { queue, later } = run([c("called", { status: "contacted", followUpAt: null, lastContactAt: ago(2) }), c("called2", { status: "contacted", followUpAt: ago(-72), lastContactAt: ago(2) })], [["called", ago(30)], ["called2", ago(30)]]);
  assert.equal(queue.length, 0);
  assert.equal(later, 1);
});

test("a new contact already called (wrong number) is not called again", () => {
  assert.equal(run([c("wrong", { source: "meta_ads", lastContactAt: ago(1) })], [["wrong", ago(9)]]).queue.length, 0);
});

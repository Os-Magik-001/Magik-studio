import assert from "node:assert/strict";
import { test } from "node:test";
import { byWait, follow, type FollowFacts } from "./follow.ts";

const facts = (f: Partial<FollowFacts>): FollowFacts => ({ status: "script", script: null, cut: null, nextShoot: null, ...f });
const AT = "2026-12-20T15:00:00.000Z";

test("a script sent to the client waits on them, even once the shoot is being planned", () => {
  for (const status of ["script", "shoot"] as const) {
    const f = follow(facts({ status, script: { status: "client_review", at: AT } }));
    assert.deepEqual([f.who, f.ask, f.since, f.stage], ["client", "script", AT, status]);
  }
});

test("a cut sent to the client waits on them", () => {
  const f = follow(facts({ status: "client_review", script: { status: "approved", at: AT }, cut: { number: 2, status: "client_review", at: AT } }));
  assert.deepEqual([f.who, f.ask, f.stage], ["client", "cut", "review"]);
  assert.match(f.say.fr, /Version 2/);
});

test("everything else is on the studio, with nothing to ask", () => {
  for (const f of [facts({}), facts({ script: { status: "changes_requested", at: AT } }), facts({ status: "shoot" }), facts({ status: "footage_in" }), facts({ status: "editing", cut: { number: 1, status: "changes_requested", at: AT } }), facts({ status: "editor_check" }), facts({ status: "approved" })]) {
    const said = follow(f);
    assert.deepEqual([said.who, said.ask, said.since], ["studio", null, null], f.status);
  }
  assert.equal(follow(facts({ status: "editing", cut: { number: 1, status: "changes_requested", at: AT } })).say.fr, "Modifications en cours");
});

test("an approved script says so, and a delivered video is done", () => {
  assert.equal(follow(facts({ script: { status: "approved", at: AT } })).say.fr, "Script approuvé");
  assert.deepEqual([follow(facts({ status: "delivered" })).who, follow(facts({ status: "delivered" })).stage], ["done", "posted"]);
});

test("the longest wait comes first, the delivered last", () => {
  const row = (f: Partial<FollowFacts>, updated: string) => ({ ...follow(facts(f)), updated });
  const old = row({ script: { status: "client_review", at: "2026-12-01T00:00:00Z" } }, "2026-12-01");
  const recent = row({ script: { status: "client_review", at: AT } }, "2026-12-23");
  const ours = row({ status: "editing" }, "2026-12-24");
  const done = row({ status: "delivered" }, "2026-12-24");
  assert.deepEqual([done, ours, recent, old].sort(byWait), [old, recent, ours, done]);
});

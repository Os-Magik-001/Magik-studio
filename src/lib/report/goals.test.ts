import assert from "node:assert/strict";
import { test } from "node:test";
import { goalsFor } from "./goals.ts";

const base = { days: 30, nextDays: 30, leads: 40, adLeads: 40, spend: 800, ads: [], firstCall: null, posts: null, perWeek: 0 };
const ad = (name: string, leads: number, spend: number) => ({ name, leads, spend, perLead: spend / leads });

test("more leads for the same budget, half of it on the cheapest ad", () => {
  const [goal] = goalsFor({ ...base, ads: [ad("Avant / après", 20, 200), ad("Promo", 20, 600)] });
  // 400 $ at 20 $ a lead, and 400 $ at 10 $.
  assert.deepEqual(goal, { kind: "leads", now: 40, goal: 60, ad: "Avant / après" });
});

test("no lead goal from an ad with a handful of leads, or without a spend", () => {
  assert.deepEqual(goalsFor({ ...base, ads: [ad("New", 3, 10)] }), []);
  assert.deepEqual(goalsFor({ ...base, spend: null, ads: [ad("A", 20, 200)] }), []);
});

test("a month still running is read at its pace", () => {
  const [goal] = goalsFor({ ...base, days: 15, leads: 20, adLeads: 20, spend: 400, ads: [ad("A", 10, 100), ad("B", 10, 300)] });
  assert.deepEqual([goal.now, goal.goal], [40, 60]);
});

test("the goal starts from every lead, not only the ones the ads count", () => {
  const [goal] = goalsFor({ ...base, leads: 50, ads: [ad("A", 20, 200), ad("B", 20, 600)] });
  assert.deepEqual([goal.now, goal.goal], [50, 70]);
});

test("the first call and the posts, only when there is something to gain", () => {
  assert.deepEqual(goalsFor({ ...base, firstCall: 190, posts: 8, perWeek: 3 }), [
    { kind: "call", now: 190, goal: 5 },
    { kind: "posts", now: 8, goal: 13, week: 3 },
  ]);
  assert.deepEqual(goalsFor({ ...base, firstCall: 4, posts: 20, perWeek: 3 }), []);
});

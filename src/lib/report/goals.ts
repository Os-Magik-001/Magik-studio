// Next month's goals, worked out from this month's own numbers: each one says where things stand,
// where to take them, and what makes it possible. A goal the numbers don't support isn't given.
// Pure: tested in src/lib/report/goals.test.ts.

import type { AdLine } from "../crm/lead-tips.ts";

export type Goal =
  // `now` is every lead of the month at its pace; the ads add what the same budget brings with
  // half of it on the best one.
  | { kind: "leads"; now: number; goal: number; ad: string }
  // Minutes from a lead's arrival to its first call.
  | { kind: "call"; now: number; goal: number }
  // Posts in the month: the week's plan over the weeks to come.
  | { kind: "posts"; now: number; goal: number; week: number };

// An ad needs this many leads before its cost says something.
const ENOUGH = 5;

export function goalsFor(input: { days: number; nextDays: number; leads: number; adLeads: number; spend: number | null; ads: Pick<AdLine, "name" | "leads" | "spend" | "perLead">[]; firstCall: number | null; posts: number | null; perWeek: number }): Goal[] {
  const goals: Goal[] = [];
  const pace = (n: number) => Math.round((n / input.days) * input.nextDays);

  // The same budget, half of it on the ad that brings the cheapest leads.
  const spend = input.spend ?? 0;
  const priced = input.ads.filter((a) => a.perLead !== null && a.perLead > 0 && a.leads >= ENOUGH);
  const best = [...priced].sort((a, b) => a.perLead! - b.perLead!)[0];
  if (best && spend > 0 && input.adLeads >= ENOUGH && input.days >= 7) {
    const usual = spend / input.adLeads;
    const budget = (spend / input.days) * input.nextDays;
    const more = budget / 2 / best.perLead! - budget / 2 / usual;
    const now = pace(input.leads);
    const goal = Math.round(now + more);
    if (goal >= now * 1.05 && goal > now) goals.push({ kind: "leads", now, goal, ad: best.name });
  }

  if (input.firstCall !== null && input.firstCall > 5) goals.push({ kind: "call", now: Math.round(input.firstCall), goal: 5 });

  if (input.posts !== null && input.perWeek > 0) {
    const now = pace(input.posts);
    const goal = Math.round((input.perWeek * input.nextDays) / 7);
    if (goal > now) goals.push({ kind: "posts", now, goal, week: input.perWeek });
  }
  return goals;
}

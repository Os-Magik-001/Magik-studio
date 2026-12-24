// The tips about Meta ad leads:  node --test "src/lib/crm/*.test.ts"

import assert from "node:assert/strict";
import { test } from "node:test";
import { leadAdvice, type TipAd, type TipCall, type TipLead } from "./lead-tips.ts";

const NOW = Date.parse("2026-12-17T20:00:00Z");
const MIN = 60_000;
const ago = (minutes: number) => new Date(NOW - minutes * MIN).toISOString();
const lead = (id: string, minutesAgo: number, over: Partial<TipLead> = {}): TipLead => ({ id, name: `Lead ${id}`, status: "new", ownerId: "s1", at: ago(minutesAgo), followUpAt: null, adId: null, adName: null, formName: "Scan gratuit", platform: "facebook", ...over });
const call = (leadId: string, minutesAgo: number, outcome: string): TipCall => ({ leadId, outcome, calledAt: ago(minutesAgo) });
const run = (leads: TipLead[], calls: TipCall[] = [], ads: TipAd[] = [], lang: "en" | "fr" = "en") => leadAdvice({ leads, calls, ads, now: NOW, zone: "America/Toronto" }, lang);

test("leads nobody called come first, with how long the oldest has waited", () => {
  const { tips, stats } = run([lead("a", 30), lead("b", 200)]);
  assert.equal(stats.waiting, 2);
  assert.equal(Math.round(stats.oldestWait!), 200);
  assert.equal(tips[0].id, "waiting");
  assert.equal(tips[0].title, "2 leads are waiting for a first call. The oldest has waited 3 h 20.");
  const fr = run([lead("a", 30)], [], [], "fr").tips[0];
  assert.equal(fr.title, "1 lead attend un premier appel. Le plus ancien attend depuis 30 min.");
});

test("a slow first call is a fix, a fast one is kept", () => {
  // Five leads, each called 2 hours after it came in.
  const leads = ["a", "b", "c", "d", "e"].map((id) => lead(id, 3000, { status: "contacted" }));
  const slow = run(leads, leads.map((l) => call(l.id, 3000 - 120, "talked")));
  assert.equal(slow.stats.firstCall, 120);
  assert.ok(slow.tips.some((t) => t.id === "slow" && t.title.startsWith("A new lead waits 2 h on average")));
  const fast = run(leads, leads.map((l) => call(l.id, 3000 - 3, "talked")));
  assert.ok(fast.tips.some((t) => t.id === "fast"));
  assert.equal(fast.stats.within5, 1);
  assert.ok(!fast.tips.some((t) => t.id === "slow"));
});

test("their own proof: leads called within the hour answered more", () => {
  const quick = ["a", "b", "c", "d", "e"].map((id) => lead(id, 5000, { status: "contacted" }));
  const late = ["f", "g", "h", "i", "j"].map((id) => lead(id, 5000, { status: "contacted" }));
  const calls = [...quick.map((l) => call(l.id, 5000 - 10, "talked")), ...late.map((l, i) => call(l.id, 5000 - 300, i < 1 ? "talked" : "no_answer"))];
  const slow = run([...quick, ...late], calls).tips.find((t) => t.id === "slow")!;
  assert.match(slow.title, /The ones called within the hour answered 100% of the time, the others 20%\./);
});

test("one or two tries with no answer and no call-back set", () => {
  const leads = [lead("a", 4000, { status: "contacted" }), lead("b", 4000, { status: "contacted" }), lead("c", 4000, { status: "contacted", followUpAt: ago(-60) })];
  const calls = [call("a", 3000, "no_answer"), call("b", 3000, "voicemail"), call("b", 2500, "no_answer"), call("c", 3000, "no_answer")];
  const tip = run(leads, calls).tips.find((t) => t.id === "tries")!;
  assert.equal(tip.title, "2 leads got only one or two tries with no answer, and no call-back set.");
});

test("an ad that costs twice the usual, and one that spends with no lead", () => {
  const leads = [
    ...["a", "b", "c", "d"].map((id) => lead(id, 2000, { adId: "cheap", adName: "Avant après", status: "contacted" })),
    ...["e", "f", "g"].map((id) => lead(id, 2000, { adId: "mid", adName: "Témoignage", status: "contacted" })),
    ...["h", "i", "j"].map((id) => lead(id, 2000, { adId: "dear", adName: "Promo hiver", status: "contacted" })),
  ];
  const ads: TipAd[] = [
    { adId: "cheap", name: "Avant après", campaign: "Déc", status: "ACTIVE", currency: "CAD", spend7: 40, spend30: 80, leads7: 2, leads30: 4 },
    { adId: "mid", name: "Témoignage", campaign: "Déc", status: "ACTIVE", currency: "CAD", spend7: 30, spend30: 75, leads7: 1, leads30: 3 },
    { adId: "dear", name: "Promo hiver", campaign: "Déc", status: "ACTIVE", currency: "CAD", spend7: 90, spend30: 300, leads7: 0, leads30: 3 },
  ];
  const { tips, stats, ads: lines } = run(leads, leads.map((l) => call(l.id, 1990, "talked")), ads);
  const cost = tips.find((t) => t.id === "cost:dear")!;
  assert.equal(cost.title, "The ad “Promo hiver” costs $100 a lead, 4 times your usual cost ($25.00).");
  assert.match(cost.action, /Move its budget to “Avant après” \(\$20\.00 a lead\)/);
  const idle = tips.find((t) => t.id === "idle:dear")!;
  assert.equal(idle.title, "The ad “Promo hiver” spent $90.00 this week without bringing a single lead.");
  assert.equal(stats.spend, 455);
  assert.equal(Math.round(stats.perLead! * 100) / 100, 45.5);
  assert.equal(lines.find((a) => a.adId === "cheap")!.perLead, 20);
  const fr = run(leads, [], ads, "fr").tips.find((t) => t.id === "cost:dear")!;
  assert.match(fr.title, /^La pub « Promo hiver » coûte 100\s\$ par lead/);
});

test("the ad whose leads book a meeting", () => {
  const good = ["a", "b", "c", "d", "e"].map((id, i) => lead(id, 3000, { adId: "good", adName: "Scan offert", status: i < 3 ? "call_booked" : "contacted" }));
  const poor = ["f", "g", "h", "i", "j"].map((id) => lead(id, 3000, { adId: "poor", adName: "Rabais", status: "contacted" }));
  const tip = run([...good, ...poor], [...good, ...poor].map((l) => call(l.id, 2990, "talked"))).tips.find((t) => t.id === "book:good")!;
  assert.equal(tip.title, "The ad “Scan offert” brings leads who book: 3 of 5.");
});

test("wrong numbers by form, and the hours leads arrive", () => {
  const leads = Array.from({ length: 16 }, (_, i) => lead(`l${i}`, 1440 * (i + 1) + 60 * 0, { status: "contacted", at: `2026-12-${String(16 - (i % 14)).padStart(2, "0")}T${i < 12 ? "23" : "14"}:30:00Z` }));
  const calls = leads.map((l, i) => call(l.id, 10, i < 4 ? "wrong_number" : "talked"));
  const { tips } = run(leads, calls);
  assert.ok(tips.some((t) => t.id === "wrong:Scan gratuit" && t.title === "4 of 16 leads from the form “Scan gratuit” had a wrong number."));
  // 23:30 UTC is 6:30 p.m. in Toronto.
  const hours = tips.find((t) => t.id === "hours")!;
  assert.equal(hours.title, "75% of your leads arrive between 4 p.m. and 7 p.m.");
});

test("nothing to say without leads", () => {
  const { tips, stats } = run([]);
  assert.deepEqual(tips, []);
  assert.equal(stats.month, 0);
  assert.equal(stats.firstCall, null);
});

test("a month's report counts the leads since its first day, a 31st day included", () => {
  const day = 24 * 60;
  const leads = [lead("a", 30.5 * day), lead("b", 10 * day), lead("c", 40 * day)];
  const month = leadAdvice({ leads, calls: [], ads: [], now: NOW, zone: "America/Toronto", from: NOW - 31 * day * MIN }, "en");
  assert.equal(month.stats.month, 2);
  assert.equal(run(leads).stats.month, 1);
});

import assert from "node:assert/strict";
import { test } from "node:test";
import { canText, fitText, nextAt, openAt, plainText, refusal, stopsFor, type Followed, type TextFacts } from "./text-agent.ts";

// node --test "src/lib/crm/*.test.ts"

const at = (iso: string) => Date.parse(iso);
const iso = (n: number | null) => (n === null ? null : new Date(n).toISOString());

test("nobody is texted at night, nor reminded on a Sunday", () => {
  // Wednesday Dec 23, 2026 in Montréal (UTC-5).
  assert.equal(iso(openAt(at("2026-12-23T18:00:00Z"), false)), "2026-12-23T18:00:00.000Z");
  assert.equal(iso(openAt(at("2026-12-23T08:00:00Z"), false)), "2026-12-23T14:00:00.000Z", "3 a.m. waits for 9");
  assert.equal(iso(openAt(at("2026-12-24T02:00:00Z"), false)), "2026-12-24T14:00:00.000Z", "9 p.m. waits for the next morning");
  // Christmas: a hello to who just asked, no reminder.
  assert.equal(iso(openAt(at("2026-12-25T16:00:00Z"), false)), "2026-12-25T16:00:00.000Z");
  assert.equal(iso(openAt(at("2026-12-25T16:00:00Z"), true)), "2026-12-26T15:00:00.000Z");
  // Saturday at 7 p.m.: Sunday at 10 for a hello, Monday at 9 for a reminder.
  assert.equal(iso(openAt(at("2026-12-27T00:00:00Z"), false)), "2026-12-27T15:00:00.000Z");
  assert.equal(iso(openAt(at("2026-12-27T00:00:00Z"), true)), "2026-12-28T14:00:00.000Z");
});

test("the reminders: the next day, then 3 and 7 days after the hello", () => {
  const hello = at("2026-12-21T18:00:00Z");
  const one = nextAt(0, hello, 0)!;
  const two = nextAt(1, one, 0)!;
  const three = nextAt(2, two, 0)!;
  assert.deepEqual([one, two, three].map(iso), ["2026-12-22T15:30:00.000Z", "2026-12-24T21:45:00.000Z", "2026-12-28T17:15:00.000Z"]);
  assert.equal(nextAt(3, three, 0), null);
  // A summer day (UTC-4), and a reminder that would fall on a Sunday.
  assert.equal(iso(nextAt(0, at("2026-07-11T17:00:00Z"), 0)), "2026-07-13T13:00:00.000Z");
});

const lead: Followed = { stage: "new", isClient: false, asksNoMore: false, wrote: false, teamWrote: false, calls: [], meeting: false, lastFailed: false };

test("it stops as soon as they answer or someone takes over", () => {
  assert.equal(stopsFor(lead), null);
  assert.equal(stopsFor({ ...lead, stage: "contacted", calls: ["no_answer", "voicemail"] }), null, "a missed call doesn't stop it");
  assert.equal(stopsFor({ ...lead, stage: "contacted", calls: ["talked"] }), "team");
  assert.equal(stopsFor({ ...lead, stage: "contacted" }), "stage", "moved by hand");
  assert.equal(stopsFor({ ...lead, wrote: true }), "replied");
  assert.equal(stopsFor({ ...lead, wrote: true, asksNoMore: true }), "stop");
  assert.equal(stopsFor({ ...lead, teamWrote: true }), "team");
  assert.equal(stopsFor({ ...lead, meeting: true }), "stage");
  assert.equal(stopsFor({ ...lead, stage: "won" }), "stage");
  assert.equal(stopsFor({ ...lead, lastFailed: true }), "failed");
});

test("refusals and numbers", () => {
  assert.deepEqual(["21610", "21614", "20003", "unreached", ""].map(refusal), ["stop", "number", "later", "later", "later"]);
  assert.deepEqual(["+15145550199", "+12125550100", "+33612345678", "+10145550199", null].map(canText), [true, true, false, false, false]);
});

const facts: TextFacts = { step: 0, tongue: "fr", firstName: "Julie", business: "Studio Nord", source: "meta", offer: "Des vidéos pour les cliniques, à partir de 900 $ par mois.", answers: [{ label: "Budget", value: "1000 à 2000 $" }], link: "https://nord.example/book/sam" };

test("every text says who writes and how to stop, and fits a text or two", () => {
  for (const tongue of ["fr", "en"] as const)
    for (const source of ["meta", "quiz"] as const)
      for (const link of [facts.link, null])
        for (let step = 0; step < 4; step++) {
          const said = plainText({ ...facts, tongue, source, link, step });
          assert.match(said, /Julie/);
          assert.match(said, /Studio Nord/);
          assert.match(said, /STOP/);
          assert.ok(said.length <= 240, `${said.length}: ${said}`);
        }
});

test("a written text goes only when it holds nothing made up", () => {
  const ok = "Bonjour Julie, ici Studio Nord. Merci pour votre demande! Quand peut-on vous appeler?";
  assert.equal(fitText(ok, facts), `${ok} Répondez STOP pour ne plus recevoir de textos.`);
  assert.ok(fitText(`${ok} Ou choisissez ici : ${facts.link}`, facts));
  assert.ok(fitText("Bonjour Julie, ici Studio Nord. Nos forfaits commencent à 900 $ par mois, on en parle?", facts));
  assert.equal(fitText("Bonjour Julie, ici Studio Nord. Seulement 499 $ aujourd'hui, on en parle?", facts), null, "a price nobody gave");
  assert.equal(fitText("Bonjour Julie, merci pour votre demande! Quand peut-on vous appeler?", facts), null, "who writes?");
  assert.equal(fitText(`${ok} https://other.example/x`, facts), null);
  assert.equal(fitText(`${ok} 🎉`, facts), null);
  assert.equal(fitText("Bonjour [prénom], ici Studio Nord. Quand peut-on vous appeler?", facts), null);
  assert.equal(fitText(`${ok} ${"Encore un mot. ".repeat(20)}`, facts), null);
});

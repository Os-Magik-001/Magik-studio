// The call script:  node --test "src/lib/crm/*.test.ts"

import assert from "node:assert/strict";
import { test } from "node:test";
import { callScript, tongueFor, type QuizFacts, type ScriptFacts } from "./script.ts";

const QUIZ: QuizFacts = { level: 2, levelName: { en: "Traction", fr: "La Traction" }, brake: "sales", brakeLine: { en: "People ask, then don't buy.", fr: "On vous demande, puis on n'achète pas." }, noBudget: false, startsNow: false, wantsCall: false, callTime: null };
const base = (over: Partial<ScriptFacts> = {}): ScriptFacts => ({ seller: "Felix", studio: "Techform", firstName: "Camille", business: "Clinique Horizon", source: "manual", stage: "new", quiz: null, last: null, meetingAt: null, hasLink: false, ...over });
const when = () => "Tuesday at 2:30 p.m.";
const text = (f: ScriptFacts, t: "en" | "fr" = "en") => callScript(f, t, when);

test("every script has the same five short steps and a voicemail", () => {
  const s = text(base());
  assert.deepEqual(s.steps.map((x) => x.label), ["Open", "Why you're calling", "Ask", "Offer the next step", "If they hesitate"]);
  assert.equal(s.steps[0].say, "Hi Camille, it's Felix from Techform. Do you have two minutes?");
  assert.match(s.steps[1].say, /businesses like Clinique Horizon/);
  assert.match(s.voicemail, /^Hi Camille, it's Felix from Techform, I'm calling about Clinique Horizon\./);
  assert.ok(s.steps.every((x) => x.say.length < 420));
});

test("a quiz lead hears what the quiz found, and is asked about what holds them back", () => {
  const s = text(base({ source: "quiz", quiz: QUIZ }));
  assert.equal(s.steps[1].say, "You took our quiz about Clinique Horizon. It puts you at level 2, Traction. What holds you back most is sales: people ask, then don't buy.");
  assert.match(s.steps[2].say, /Out of ten who ask, how many buy\?/);
  assert.match(s.voicemail, /about your quiz/);
});

test("someone who asked for a call, with no budget, gets a softer ask", () => {
  const s = text(base({ source: "quiz", quiz: { ...QUIZ, wantsCall: true, callTime: "morning", noBudget: true } }));
  assert.match(s.steps[1].say, /^You asked for a call in the morning after our quiz\./);
  assert.match(s.steps[3].say, /No budget is needed to talk/);
});

test("the last call changes the reason: tried, asked to call back, already spoke", () => {
  assert.match(text(base({ last: { outcome: "no_answer", daysAgo: 1, notes: null } })).steps[1].say, /^I tried to reach you yesterday\. I'm calling because/);
  assert.equal(text(base({ last: { outcome: "call_back", daysAgo: 2, notes: "After her shift, around 5." } })).steps[1].say, "You asked me to call you back: “After her shift, around 5”.");
  assert.match(text(base({ last: { outcome: "talked", daysAgo: 0, notes: null }, quiz: QUIZ })).steps[1].say, /^We spoke earlier today\. I wanted to see where you are with it\.$/);
});

test("a meeting ahead turns the call into a confirmation", () => {
  const s = text(base({ stage: "call_booked", meetingAt: "2026-12-15T19:30:00Z", quiz: QUIZ }));
  assert.equal(s.steps[1].say, "I'm calling to confirm our meeting on Tuesday at 2:30 p.m. Is that still good for you?");
  assert.match(s.steps[3].say, /prepare for our meeting/);
  assert.match(s.voicemail, /confirming our meeting/);
});

test("the caller's booking link is offered when it is open, and French reads as French", () => {
  assert.match(text(base({ hasLink: true })).steps[3].say, /send you my link/);
  const fr = text(base({ source: "quiz", quiz: QUIZ, hasLink: true }), "fr");
  assert.equal(fr.steps[0].say, "Bonjour Camille, c'est Felix de Techform. Avez-vous deux minutes ?");
  assert.equal(fr.steps[1].say, "Vous avez rempli notre questionnaire sur Clinique Horizon. Il vous place au niveau 2, La Traction. Ce qui vous freine le plus, c'est la vente : on vous demande, puis on n'achète pas.");
  assert.deepEqual(fr.steps.map((x) => x.label), ["Ouverture", "Pourquoi vous appelez", "Demandez", "Proposez la suite", "S'ils hésitent"]);
});

test("the script opens in the contact's language when known, else in the caller's", () => {
  assert.equal(tongueFor({ locale: "fr", quiz: true }, "en"), "fr");
  assert.equal(tongueFor({ locale: "en", quiz: true }, "fr"), "en");
  // Added by hand or booked on a link: the language isn't known, the caller's is used.
  assert.equal(tongueFor({ locale: "en", quiz: false }, "fr"), "fr");
  assert.equal(tongueFor({ locale: null, quiz: false }, "en"), "en");
  const fr = callScript(base({ stage: "call_booked", meetingAt: "2026-12-15T19:30:00Z" }), "fr", () => "mardi à 14 h 30");
  assert.equal(fr.steps[1].say, "Je vous appelle pour confirmer notre rendez-vous de mardi à 14 h 30. C'est toujours bon pour vous ?");
  assert.match(fr.voicemail, /^Bonjour Camille, c'est Felix de Techform, je confirme notre rendez-vous/);
});

test("a contact with no business name is not called by their own name twice", () => {
  assert.match(text(base({ business: "Camille" })).steps[1].say, /we help businesses like yours get more clients/);
  assert.match(text(base({ business: null }), "fr").steps[1].say, /des entreprises comme la vôtre/);
});

test("someone who sent a Meta lead form hears where and when, and their own answer", () => {
  const meta = { form: "Scan corporel gratuit", platform: "instagram" as const, minutesAgo: 6, answer: { label: "Quel est votre budget ?", value: "moins de 5000$" } };
  const fr = text(base({ source: "meta", meta }), "fr");
  assert.equal(fr.steps[1].say, "Vous avez rempli notre formulaire sur Instagram il y a quelques minutes (« Scan corporel gratuit »). Vous avez répondu « moins de 5000$ » à « Quel est votre budget ? ».");
  assert.match(fr.steps[2].say, /^Qu'est-ce qui vous a donné envie de remplir le formulaire/);
  assert.match(fr.voicemail, /je vous appelle au sujet de votre demande sur Instagram\./);
  const en = text(base({ source: "meta", meta: { ...meta, platform: null, minutesAgo: 3000, answer: null } }));
  assert.equal(en.steps[1].say, "You filled in our form on Facebook or Instagram 2 days ago (“Scan corporel gratuit”).");
});

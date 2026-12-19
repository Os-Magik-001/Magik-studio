// Texts to contacts:  node --test "src/lib/crm/*.test.ts"

import assert from "node:assert/strict";
import { test } from "node:test";
import type { ScriptFacts } from "./script.ts";
import { stopWord, textParts, textTemplates, tidyText } from "./texts.ts";

const base = (over: Partial<ScriptFacts> = {}): ScriptFacts => ({ seller: "Felix", studio: "Techform", firstName: "Camille", business: "Clinique Horizon", source: "manual", stage: "new", quiz: null, last: null, meetingAt: null, hasLink: false, ...over });
const when = () => "mardi à 14 h 30";
const NOW = Date.parse("2026-12-19T15:00:00Z");

test("curly quotes and long dashes become plain ones, so a text stays in the narrow alphabet", () => {
  assert.equal(tidyText("  C’est «bon» — “ok”…  \n\n\n\nMerci "), "C'est «bon» - \"ok\"...\n\nMerci");
});

test("the phone company's count: 160 plain characters, 70 once an accent like ê is in", () => {
  assert.deepEqual(textParts("a".repeat(160)), { parts: 1, wide: false, length: 160 });
  assert.equal(textParts("a".repeat(161)).parts, 2);
  assert.equal(textParts("a".repeat(306)).parts, 2);
  assert.equal(textParts("a".repeat(307)).parts, 3);
  // é, è, à, ù are in the narrow alphabet; ê is not.
  assert.equal(textParts("Bonjour, vous êtes là?").wide, true);
  assert.equal(textParts("Déjà réservé à midi").wide, false);
  assert.equal(textParts("ê" + "a".repeat(69)).parts, 1);
  assert.equal(textParts("ê" + "a".repeat(70)).parts, 2);
  // The euro sign takes two places.
  assert.equal(textParts("€").length, 2);
});

test("STOP, ARRÊT and their kin stop texts; START or OUI bring them back; a sentence does neither", () => {
  for (const w of ["STOP", "stop.", " Arrêt ", "ARRET", "désabonner", "Unsubscribe!"]) assert.equal(stopWord(w), "stop", w);
  for (const w of ["START", "oui", "Yes"]) assert.equal(stopWord(w), "start", w);
  for (const w of ["Stop calling me after 5pm", "Oui, demain 10h", "", "   "]) assert.equal(stopWord(w), null, w);
});

test("a new contact gets a first hello, naming the studio and how to stop", () => {
  const [hello, ...rest] = textTemplates(base({ source: "meta" }), "fr", null, when, NOW);
  assert.equal(hello.id, "hello");
  assert.equal(hello.text, "Bonjour Camille, ici Felix de Techform. Merci d'avoir rempli notre formulaire! Quand puis-je vous appeler? Répondez STOP pour ne plus recevoir de textos.");
  assert.equal(rest.length, 0);
  assert.match(textTemplates(base(), "en", null, when, NOW)[0].text, /^Hi Camille, it's Felix from Techform\. Thanks for your interest! .* Reply STOP/);
});

test("after a call nobody took, the 'I tried to call' text comes first, then the booking link", () => {
  const list = textTemplates(base({ stage: "contacted", last: { outcome: "no_answer", daysAgo: 0, notes: null } }), "fr", "https://tf.example/book/felix", when, NOW);
  assert.deepEqual(list.map((x) => x.id), ["missed", "link"]);
  assert.match(list[1].text, /ici : https:\/\/tf\.example\/book\/felix Felix de Techform$/);
});

test("a meeting ahead puts the reminder first, in the seller's clock, and leaves the link out", () => {
  const list = textTemplates(base({ stage: "call_booked", meetingAt: "2026-12-22T19:30:00Z", last: { outcome: "booked", daysAgo: 1, notes: null } }), "fr", "https://x/book/f", when, NOW);
  assert.deepEqual(list.map((x) => x.id), ["reminder", "thanks"]);
  assert.equal(list[0].text, "Bonjour Camille, petit rappel de notre rendez-vous mardi à 14 h 30. À bientôt! Felix de Techform");
  // A meeting already past is no reminder.
  assert.ok(!textTemplates(base({ meetingAt: "2026-12-18T19:30:00Z" }), "fr", null, when, NOW).some((x) => x.id === "reminder"));
});

test("every ready-made text fits in two texts or fewer", () => {
  const facts = base({ source: "quiz", stage: "contacted", meetingAt: "2026-12-22T19:30:00Z", last: { outcome: "talked", daysAgo: 1, notes: null } });
  for (const tongue of ["en", "fr"] as const) for (const x of [...textTemplates(facts, tongue, "https://patricia-tf.vercel.app/book/patricia", when, NOW), ...textTemplates(base({ source: "meta" }), tongue, "https://patricia-tf.vercel.app/book/patricia", when, NOW)]) assert.ok(textParts(x.text).parts <= 2, x.text);
});

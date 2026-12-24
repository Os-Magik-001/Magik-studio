import assert from "node:assert/strict";
import { test } from "node:test";
import { heardLine, inOrder, summaryText, trackOf, transcriptText, worthSumming } from "./call-lines.ts";

const event = (fields: Record<string, string>) => new URLSearchParams({ TranscriptionEvent: "transcription-content", Final: "true", SequenceId: "3", Timestamp: "2026-12-22T15:00:02.120Z", ...fields });

test("each side of the call is named from the browser's leg", () => {
  assert.equal(trackOf("inbound_track"), "seller");
  assert.equal(trackOf("outbound_track"), "contact");
  // They called the studio: it's their leg.
  assert.equal(trackOf("inbound_track", true), "contact");
  assert.equal(trackOf("outbound_track", true), "seller");
  assert.equal(trackOf("both_tracks"), null);
  assert.equal(trackOf(null), null);
});

test("only final lines with words are kept", () => {
  const line = heardLine(event({ Track: "outbound_track", TranscriptionData: JSON.stringify({ transcript: "  Oui,   bonjour!  ", confidence: 0.9 }) }));
  assert.deepEqual(line, { track: "contact", seq: 3, said: "Oui, bonjour!", at: "2026-12-22T15:00:02.120Z" });
  assert.equal(heardLine(event({ Track: "inbound_track", Final: "false", TranscriptionData: '{"transcript":"Allô"}' })), null);
  assert.equal(heardLine(event({ TranscriptionEvent: "transcription-started", Track: "inbound_track" })), null);
  assert.equal(heardLine(event({ Track: "inbound_track", TranscriptionData: '{"transcript":""}' })), null);
  assert.equal(heardLine(event({ Track: "inbound_track", TranscriptionData: "not json" })), null);
  assert.equal(heardLine(event({ Track: "inbound_track", SequenceId: "-1", TranscriptionData: '{"transcript":"x"}' })), null);
  const late = heardLine(event({ Track: "inbound_track", Timestamp: "", TranscriptionData: '{"transcript":"Allô"}' }), new Date("2026-12-22T16:00:00Z"));
  assert.equal(late?.at, "2026-12-22T16:00:00.000Z");
});

const lines = [
  { track: "contact", seq: 1, said: "Oui, bonjour, c'est Marie.", said_at: "2026-12-22T15:00:03Z" },
  { track: "seller", seq: 1, said: "Bonjour Marie, ici Alex de Techform.", said_at: "2026-12-22T15:00:01Z" },
  { track: "seller", seq: 2, said: "Je vous appelle pour votre demande de soumission.", said_at: "2026-12-22T15:00:06Z" },
];

test("the conversation is put back in the order it was said", () => {
  assert.deepEqual(inOrder(lines).map((l) => `${l.track}${l.seq}`), ["seller1", "contact1", "seller2"]);
  assert.equal(transcriptText(lines, { seller: "Alex", contact: "Marie" }).split("\n")[0], "Alex: Bonjour Marie, ici Alex de Techform.");
});

test("a call is summed up only when both spoke and enough was said", () => {
  assert.ok(worthSumming(lines));
  assert.ok(!worthSumming(lines.filter((l) => l.track === "seller")));
  assert.ok(!worthSumming([{ track: "seller", seq: 1, said: "Allô?", said_at: "x" }, { track: "contact", seq: 1, said: "Oui?", said_at: "y" }]));
});

test("the summary keeps six points and the next step last", () => {
  const text = summaryText(["- Wants a quote", "• Budget 5k", "", "1. Call Friday", "a", "b", "c", "d"], "  Send the quote ", "en");
  const rows = text.split("\n");
  assert.equal(rows.length, 7);
  assert.equal(rows[0], "Wants a quote");
  assert.equal(rows[2], "Call Friday");
  assert.equal(rows[6], "Next step: Send the quote");
  assert.equal(summaryText(["Veut une soumission"], "Envoyer la soumission", "fr").split("\n")[1], "Prochaine étape : Envoyer la soumission");
  assert.equal(summaryText(["x"], null, "fr"), "x");
});

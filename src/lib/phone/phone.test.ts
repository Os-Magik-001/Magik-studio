import assert from "node:assert/strict";
import { test } from "node:test";
import { e164, readable } from "./number.ts";
import { endedAs, isSigned, recordedNotice, ring, signatureOf, voiceToken } from "./wire.ts";

// node --test "src/lib/phone/*.test.ts"

test("numbers, however they are typed", () => {
  const same: [string, string | null][] = [
    ["514 555-0199", "+15145550199"],
    ["(514) 555-0199", "+15145550199"],
    ["1-514-555-0199", "+15145550199"],
    ["+1 514.555.0199", "+15145550199"],
    ["514-555-0199 poste 12", "+15145550199"],
    ["514-555-0199 x204", "+15145550199"],
    ["514-555-0199, ext. 4", "+15145550199"],
    ["+33 6 12 34 56 78", "+33612345678"],
    ["0033 6 12 34 56 78", "+33612345678"],
    ["011 33 6 12 34 56 78", "+33612345678"],
    ["+44 (0)20 7946 0018", "+442079460018"],
    // The 1 of Canada was forgotten after the "+".
    ["+4372382019", "+14372382019"],
    ["+647 927 0199", "+16479270199"],
    ["+(514) 555-0199", "+15145550199"],
    // The country code stands apart: New Zealand, Denmark.
    ["+64 7 927 0199", "+6479270199"],
    ["+45 23 45 67 89", "+4523456789"],
    // The country can't be guessed, or it isn't a number.
    ["06 12 34 56 78", null],
    ["555-0199", null],
    ["114 555-0199", null],
    ["+1 014 555 0199", null],
    ["514 555-0199 or 438 555-0100", null],
    ["911", null],
    ["", null],
  ];
  for (const [typed, expected] of same) assert.equal(e164(typed), expected, typed);
  assert.equal(readable("+15145550199"), "(514) 555-0199");
  assert.equal(readable("+33612345678"), "+33612345678");
});

test("the signature is the one Twilio's own library expects", () => {
  const fields = new URLSearchParams({ CallSid: "CA1234567890ABCDE", Caller: "+14158675309", Digits: "1234", From: "+14158675309", To: "+18005551212" });
  const url = "https://mycompany.com/myapp.php?foo=1&bar=2";
  const good = signatureOf("12345", url, fields);
  assert.equal(good, "RSOYDt4T1cUTdK1PDd93/VVr8B8=");
  assert.ok(isSigned("12345", good, url, fields));
  assert.ok(!isSigned("12346", good, url, fields));
  assert.ok(!isSigned("12345", good, `${url}&x=1`, fields));
  assert.ok(!isSigned("12345", null, url, fields));
  fields.set("To", "+19005551212");
  assert.ok(!isSigned("12345", good, url, fields));
});

test("instructions are well-formed, and nothing gets out of its quotes", () => {
  const said = ring("+15145550199", { from: "+14385550100", seconds: 35, then: 'https://a.test/api?line=1&call="><Hangup/>' });
  assert.match(said, /answerOnBridge="true"/);
  assert.match(said, /line=1&#38;call=&#34;&#62;&#60;Hangup\/&#62;"/);
  assert.equal((said.match(/<Hangup/g) ?? []).length, 0);
  assert.deepEqual(["completed", "busy", "no-answer", "canceled", "failed", null].map(endedAs), ["completed", "busy", "no_answer", "no_answer", "failed", "failed"]);
});

test("a pass names the line, the app and the person", () => {
  const token = voiceToken({ accountSid: "AC1", keySid: "SK1", keySecret: "secret", appSid: "AP1" }, "someone", 1_700_000_000_000);
  const [head, body] = token.split(".").slice(0, 2).map((part) => JSON.parse(Buffer.from(part, "base64url").toString()));
  assert.equal(head.cty, "twilio-fpa;v=1");
  assert.deepEqual(body.grants, { identity: "someone", voice: { outgoing: { application_sid: "AP1" } } });
  assert.equal(body.exp - body.iat, 4 * 3600);
});

test("a recorded call says so to the contact, records once answered, and writes both sides", () => {
  const said = ring("+15145550199", { from: "+14385550100", seconds: 35, then: "https://a.test/api/phone/ended?line=1", record: { recorded: "https://a.test/api/phone/recorded?line=1&call=c1", notice: "https://a.test/api/phone/notice?line=1", heard: "https://a.test/api/phone/heard?line=1&call=c1" } });
  assert.ok(said.indexOf("<Start><Transcription") < said.indexOf("<Dial"), "the words are written from the start");
  assert.match(said, /track="both_tracks"/);
  assert.match(said, /languageCode="multi"/);
  assert.match(said, /record="record-from-answer"/);
  assert.match(said, /recordingStatusCallback="https:\/\/a\.test\/api\/phone\/recorded\?line=1&#38;call=c1"/);
  assert.match(said, /<Number url="https:\/\/a\.test\/api\/phone\/notice\?line=1" method="POST">\+15145550199<\/Number>/);
  const plain = ring("+15145550199", { from: "+14385550100", seconds: 35 });
  assert.doesNotMatch(plain, /Transcription|record=|<Number url/);
  assert.match(recordedNotice(), /fr-CA[\s\S]*Cet appel est enregistré[\s\S]*This call is recorded/);
});

test("a copy without the words, and a call that comes in", () => {
  const copied = ring("+15145550199", { seconds: 35, record: { recorded: "https://a.test/r", notice: "https://a.test/n" } });
  assert.match(copied, /record="record-from-answer"/);
  assert.doesNotMatch(copied, /Transcription/);
  // Someone who calls the studio hears it first, and nothing is said to the person who answers.
  const incoming = ring("+14385550123", { seconds: 25, incoming: true, record: { recorded: "https://a.test/r", heard: "https://a.test/h" } });
  assert.ok(incoming.indexOf("Cet appel est enregistré") > 0 && incoming.indexOf("Cet appel est enregistré") < incoming.indexOf("<Dial"));
  assert.doesNotMatch(incoming, /<Number url/);
  assert.match(incoming, /inboundTrackLabel="contact" outboundTrackLabel="caller"/);
  assert.doesNotMatch(ring("+14385550123", { seconds: 25, incoming: true }), /enregistré|record=/);
});

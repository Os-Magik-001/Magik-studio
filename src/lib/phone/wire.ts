import { createHmac, timingSafeEqual } from "node:crypto";

// What goes over the wire with the phone provider (Twilio): the pass that lets a browser place
// a call, the proof that a request really comes from Twilio, and the instructions it is
// answered with. Plain functions, checked against Twilio's own library (wire.test.ts).

const b64 = (value: unknown) => Buffer.from(JSON.stringify(value)).toString("base64url");

// A seller's pass to place calls through the studio's line, for four hours: longer than any
// call, since a call that drops and comes back shows it again. On its own it dials nothing: the
// server picks the number (the "dial" step).
export function voiceToken(line: { accountSid: string; keySid: string; keySecret: string; appSid: string }, identity: string, now = Date.now()) {
  const iat = Math.floor(now / 1000);
  const head = b64({ cty: "twilio-fpa;v=1", typ: "JWT", alg: "HS256" });
  const body = b64({
    jti: `${line.keySid}-${iat}`,
    grants: { identity, voice: { outgoing: { application_sid: line.appSid } } },
    iat,
    exp: iat + 4 * 3600,
    iss: line.keySid,
    sub: line.accountSid,
  });
  return `${head}.${body}.${createHmac("sha256", line.keySecret).update(`${head}.${body}`).digest("base64url")}`;
}

// Twilio signs each request with the account's token: the exact address it calls, then every
// field in alphabetical order, name and value.
export function signatureOf(authToken: string, url: string, fields: URLSearchParams) {
  const names = [...new Set(fields.keys())].sort();
  const data = names.reduce((text, name) => text + [...new Set(fields.getAll(name))].sort().map((value) => name + value).join(""), url);
  return createHmac("sha1", authToken).update(data).digest("base64");
}

export function isSigned(authToken: string, signature: string | null, url: string, fields: URLSearchParams) {
  const expected = Buffer.from(signatureOf(authToken, url, fields));
  const given = Buffer.from(signature ?? "");
  return expected.length === given.length && timingSafeEqual(expected, given);
}

const xml = (text: string) => text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const response = (inside: string) => `<?xml version="1.0" encoding="UTF-8"?><Response>${inside}</Response>`;

// A call the studio records: where the recording is announced when it's ready, the message the
// contact hears before the two are joined, and, when the words are written down too, where each
// line said is sent as it's heard.
export type Recorded = { recorded: string; notice?: string; heard?: string };

const NOTICE = `<Say voice="Polly.Gabrielle" language="fr-CA">Cet appel est enregistré.</Say><Say voice="Polly.Joanna" language="en-US">This call is recorded.</Say>`;

// The words are written as they're said, in French or English (the provider tells which), each side
// on its own track. On a call the studio places, what comes in is the caller and what goes out to
// the browser is the contact; on one it receives, the other way around.
const write = (to: string, incoming: boolean) =>
  `<Start><Transcription statusCallbackUrl="${xml(to)}" track="both_tracks" transcriptionEngine="deepgram" speechModel="nova-3" languageCode="multi" partialResults="false" profanityFilter="false" inboundTrackLabel="${incoming ? "contact" : "caller"}" outboundTrackLabel="${incoming ? "caller" : "contact"}"/></Start>`;

// Ring a number and join the two. answerOnBridge: the browser keeps ringing until the person
// really answers, so the time counted is the time talked.
// Recorded: the contact hears it, alone, before the two are joined. Someone who calls the studio
// (incoming) hears it before the studio's phone rings.
export const ring = (to: string, options: { from?: string; seconds: number; then?: string; record?: Recorded; incoming?: boolean }) =>
  response(
    (options.record && options.incoming ? NOTICE : "") +
      (options.record?.heard ? write(options.record.heard, !!options.incoming) : "") +
      `<Dial answerOnBridge="true" timeout="${options.seconds}" timeLimit="7200"${options.from ? ` callerId="${xml(options.from)}"` : ""}${options.then ? ` action="${xml(options.then)}" method="POST"` : ""}${
        options.record ? ` record="record-from-answer" recordingStatusCallback="${xml(options.record.recorded)}" recordingStatusCallbackEvent="completed" recordingStatusCallbackMethod="POST"` : ""
      }><Number${options.record?.notice ? ` url="${xml(options.record.notice)}" method="POST"` : ""}>${xml(to)}</Number></Dial>`,
  );

// What the contact hears first on a recorded call, in both languages (Québec law: people are told
// a call is recorded).
export const recordedNotice = () => response(NOTICE);
export const hangUp = () => response("<Hangup/>");
// Nothing to do, nothing to say back (a text that came in).
export const quiet = () => response("");

// How Twilio says a call ended, in the app's words.
export const endedAs = (status: string | null) =>
  status === "completed" || status === "answered" ? "completed" : status === "busy" ? "busy" : status === "no-answer" || status === "canceled" ? "no_answer" : "failed";

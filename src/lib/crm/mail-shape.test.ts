import assert from "node:assert/strict";
import { test } from "node:test";
import { cleanBody, keptEmail, mailProblem } from "./mail-shape.ts";

test("a reply keeps only its new part", () => {
  assert.equal(cleanBody("Merci, ça me va.\r\n\r\n\r\nDe : Alex\nEnvoyé : lundi\nÀ : Marie\n\nAncien message"), "Merci, ça me va.");
  assert.equal(cleanBody("Sounds good.\n\nOn Mon, Dec 21, 2026 at 3:00 PM Alex <alex@a.test> wrote:\n> old"), "Sounds good.");
  assert.equal(cleanBody("Parfait\n\nLe lun. 21 déc. 2026 à 15 h, Alex a écrit :\n> vieux"), "Parfait");
  assert.equal(cleanBody("Ok\n-----Original Message-----\nFrom: x"), "Ok");
  assert.equal(cleanBody("   \n "), null);
  assert.equal(cleanBody(null), null);
});

const message = {
  id: "AAMk1",
  internetMessageId: "<abc@mail.test>",
  subject: "  Votre   soumission ",
  body: { contentType: "text", content: "Bonjour Marie" },
  from: { emailAddress: { address: "Alex@Techform.test", name: "Alex" } },
  toRecipients: [{ emailAddress: { address: "MARIE@toitures.test" } }],
  ccRecipients: [{ emailAddress: { address: "compta@techform.test" } }, { emailAddress: { address: "marie@toitures.test" } }],
  sentDateTime: "2026-12-22T15:00:00Z",
  receivedDateTime: "2026-12-22T15:00:01Z",
  hasAttachments: true,
  webLink: "https://outlook.office365.com/owa/?ItemID=AAMk1",
  isDraft: false,
};

test("a message sent from the mailbox is kept as sent, with everyone else on it", () => {
  const e = keptEmail(message, "alex@techform.test");
  assert.ok(e);
  assert.equal(e.direction, "out");
  assert.equal(e.subject, "Votre soumission");
  assert.deepEqual(e.to, ["marie@toitures.test", "compta@techform.test"]);
  assert.deepEqual(e.others, ["marie@toitures.test", "compta@techform.test"]);
  assert.equal(e.internetId, "<abc@mail.test>");
  assert.equal(e.attachments, 1);
  assert.equal(e.sentAt, "2026-12-22T15:00:00.000Z");
});

test("a message from someone else is received; drafts and senderless mail are skipped", () => {
  const e = keptEmail({ ...message, from: { emailAddress: { address: "marie@toitures.test" } }, toRecipients: [{ emailAddress: { address: "alex@techform.test" } }], ccRecipients: [] }, "alex@techform.test");
  assert.equal(e?.direction, "in");
  assert.deepEqual(e?.others, ["marie@toitures.test"]);
  assert.equal(keptEmail({ ...message, isDraft: true }, "alex@techform.test"), null);
  assert.equal(keptEmail({ ...message, from: null }, "alex@techform.test"), null);
  assert.equal(keptEmail({ ...message, internetMessageId: null }, "alex@techform.test")?.internetId, "graph:AAMk1");
});

test("Microsoft's refusals say which value is wrong", () => {
  assert.match(mailProblem("invalid_client", "AADSTS7000215: Invalid client secret provided.").en, /client secret/);
  assert.match(mailProblem("unauthorized_client", "AADSTS700016: Application not found").fr, /ID d'application/);
  assert.match(mailProblem("invalid_request", "AADSTS90002: Tenant not found").en, /tenant/);
  assert.match(mailProblem("invalid_grant", "AADSTS50173").en, /Connect it again/);
});

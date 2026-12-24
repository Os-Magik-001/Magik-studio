import assert from "node:assert/strict";
import { test } from "node:test";
import { companyOf, contactFields, dealFields, dealNote, isZohoRegion, problemOf, problemText, quoteStage, sourceText, zohoHosts } from "./zoho-shape.ts";

const marie = { firstName: "Marie", lastName: "Tremblay", business: "Toitures Tremblay", email: "marie@toitures.test", phone: "+15145550199", notes: null, valueCents: 1250050 };

test("each region has its own addresses", () => {
  assert.deepEqual(zohoHosts("ca"), { accounts: "accounts.zoho.ca", api: "www.zohoapis.ca", console: "https://api-console.zoho.ca", crm: "https://crm.zoho.ca" });
  assert.equal(zohoHosts("com.au").api, "www.zohoapis.com.au");
  assert.ok(isZohoRegion("eu"));
  assert.ok(!isZohoRegion("evil.test"));
});

test("the quote stage is the one picked, else the one that sounds like a quote", () => {
  const stages = ["Qualification", "Needs Analysis", "Proposal/Price Quote", "Closed Won"];
  assert.equal(quoteStage(stages, "Needs Analysis"), "Needs Analysis");
  assert.equal(quoteStage(stages, "Gone"), "Proposal/Price Quote");
  assert.equal(quoteStage(["Nouveau", "Soumission envoyée"], null), "Soumission envoyée");
  assert.equal(quoteStage(["A", "B"], null), null);
});

test("a person always has a last name, and a company only when it isn't their own name", () => {
  assert.deepEqual(contactFields(marie, "88"), { First_Name: "Marie", Last_Name: "Tremblay", Email: "marie@toitures.test", Phone: "+15145550199", Account_Name: { id: "88" } });
  const one = { ...marie, lastName: null, business: "Marie", email: null, phone: null };
  assert.deepEqual(contactFields(one, null), { Last_Name: "Marie" });
  assert.equal(companyOf(marie), "Toitures Tremblay");
  assert.equal(companyOf({ ...marie, business: "marie  tremblay" }), null);
});

test("the deal carries the stage, the amount in dollars and a closing date a month out", () => {
  const deal = dealFields(marie, { contact: "11", account: "88" }, "Proposal/Price Quote", new Date("2026-12-22T12:00:00Z"));
  assert.deepEqual(deal, { Deal_Name: "Toitures Tremblay", Stage: "Proposal/Price Quote", Closing_Date: "2027-01-21", Contact_Name: { id: "11" }, Account_Name: { id: "88" }, Amount: 12500.5 });
  const plain = dealFields({ ...marie, business: "Marie Tremblay", valueCents: null }, { contact: "11", account: null }, "Quote", new Date("2026-12-22T12:00:00Z"));
  assert.equal(plain.Deal_Name, "Marie Tremblay");
  assert.ok(!("Amount" in plain) && !("Account_Name" in plain));
});

test("Zoho's refusals become something a manager can act on", () => {
  assert.equal(problemOf({ code: "MANDATORY_NOT_FOUND", details: { api_name: "Lead_Source" } }), "mandatory:Lead_Source");
  assert.equal(problemOf({ code: "INVALID_DATA", details: { api_name: "Email" } }), "invalid:Email");
  assert.equal(problemOf({ code: "INVALID_TOKEN" }), "signed_out");
  assert.equal(problemOf({ code: "DUPLICATE<script>" }), "refused:DUPLICATEscript");
  assert.equal(problemOf(null), "refused:UNKNOWN");
  assert.match(problemText("mandatory:Lead_Source").fr, /« Lead Source »/);
  assert.match(problemText("not_linked").en, /CRM › More › Zoho/);
});

test("the note tells where they came from and what the calls said", () => {
  const note = dealNote({ source: "meta", calls: [{ at: "2026-12-21T15:00:00Z", outcome: "Rendez-vous pris", summary: "Veut une soumission", notes: "Rappeler lundi" }], emails: 2, texts: 3 }, "fr");
  assert.deepEqual(note.split("\n"), ["Envoyé depuis le CRM à l'étape Soumission.", "Source : meta", "3 texto(s), 2 courriel(s) échangés.", "", "2026-12-21 · Rendez-vous pris", "Veut une soumission", "Rappeler lundi"]);
});

test("the source reads as the Contacts list says it", () => {
  assert.equal(sourceText("meta_ads", false, "fr"), "Pub Meta");
  assert.equal(sourceText("booking", false, "en"), "Booking link");
  assert.equal(sourceText("manual", true, "fr"), "Quiz");
  assert.equal(sourceText(null, false, "fr"), null);
});

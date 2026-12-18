// A Meta lead made into a contact:  node --test "src/lib/crm/*.test.ts"

import assert from "node:assert/strict";
import { test } from "node:test";
import { instantOf, leadsCounted, ownAnswers, parseLead, phoneKey, type FormInfo } from "./meta-parse.ts";

const FORM: FormInfo = { id: "880001", name: "Scan corporel gratuit", locale: "fr_CA", questions: { "quel_est_votre_budget?": "Quel est votre budget ?" } };

test("a lead with a full name, email, phone and a question of the form's own", () => {
  const p = parseLead(
    {
      id: "1234567890123",
      created_time: "2026-12-17T18:50:34+0000",
      field_data: [
        { name: "full_name", values: ["Camille  Tremblay Roy"] },
        { name: "email", values: ["Camille@Exemple.CA"] },
        { name: "phone_number", values: ["+15145550123"] },
        { name: "quel_est_votre_budget?", values: ["moins_de_5000$"] },
      ],
      ad_id: "6001",
      ad_name: "Promo hiver",
      campaign_name: "Leads décembre",
      platform: "ig",
      is_organic: false,
    },
    FORM,
  )!;
  assert.equal(p.externalId, "1234567890123");
  assert.equal(p.createdAt, "2026-12-17T18:50:34.000Z");
  assert.equal(p.firstName, "Camille");
  assert.equal(p.lastName, "Tremblay Roy");
  assert.equal(p.business, "Camille Tremblay Roy");
  assert.equal(p.email, "camille@exemple.ca");
  assert.equal(p.phone, "+15145550123");
  assert.equal(p.locale, "fr");
  assert.equal(p.platform, "instagram");
  assert.equal(p.organic, false);
  assert.equal(p.formName, "Scan corporel gratuit");
  assert.equal(p.adName, "Promo hiver");
  assert.deepEqual(ownAnswers(p.answers), [{ key: "quel_est_votre_budget?", label: "Quel est votre budget ?", value: "moins de 5000$" }]);
  // The standard questions keep no label of their own: the screen names them in its language.
  assert.equal(p.answers[0].label, "");
});

test("first and last name, a company, no ad (sent from the Page)", () => {
  const p = parseLead({ id: "99999", created_time: "2026-12-01T10:00:00+0000", field_data: [{ name: "first_name", values: ["Luc"] }, { name: "last_name", values: ["Gagnon"] }, { name: "work_email", values: ["luc@clinique.ca"] }, { name: "company_name", values: ["Clinique Horizon"] }], platform: "fb", is_organic: "1" }, null)!;
  assert.equal(p.firstName, "Luc");
  assert.equal(p.lastName, "Gagnon");
  assert.equal(p.business, "Clinique Horizon");
  assert.equal(p.email, "luc@clinique.ca");
  assert.equal(p.phone, null);
  assert.equal(p.platform, "facebook");
  assert.equal(p.organic, true);
  assert.equal(p.locale, "en");
  assert.equal(p.adId, null);
});

test("a lead without an email or a phone can't be a contact", () => {
  assert.equal(parseLead({ id: "12345", created_time: "2026-12-01T10:00:00+0000", field_data: [{ name: "full_name", values: ["Sans Contact"] }, { name: "email", values: ["pas-un-courriel"] }, { name: "phone_number", values: ["12"] }] }, null), null);
  assert.equal(parseLead({ id: "", created_time: "2026-12-01T10:00:00+0000", field_data: [{ name: "email", values: ["a@b.ca"] }] }, null), null);
  assert.equal(parseLead({ id: "12345", created_time: "nope", field_data: [{ name: "email", values: ["a@b.ca"] }] }, null), null);
});

test("no name at all: what is before the @", () => {
  const p = parseLead({ id: "12345", created_time: "2026-12-01T10:00:00+0000", field_data: [{ name: "email", values: ["marie.l@exemple.ca"] }] }, null)!;
  assert.equal(p.firstName, "marie.l");
  assert.equal(p.business, "marie.l");
});

test("an unknown question without its form gets a readable label", () => {
  const p = parseLead({ id: "12345", created_time: "2026-12-01T10:00:00+0000", field_data: [{ name: "email", values: ["a@b.ca"] }, { name: "when_do_you_want_to_start?", values: ["this_week"] }] }, null)!;
  assert.deepEqual(ownAnswers(p.answers), [{ key: "when_do_you_want_to_start?", label: "When do you want to start?", value: "this week" }]);
});

test("times, phones and Meta's lead counts", () => {
  assert.equal(instantOf("2026-12-17T18:50:34+0000"), "2026-12-17T18:50:34.000Z");
  assert.equal(instantOf("2026-12-17T13:50:34-0500"), "2026-12-17T18:50:34.000Z");
  assert.equal(instantOf(undefined), null);
  assert.equal(phoneKey("+1 (514) 555-0123"), phoneKey("514.555.0123"));
  assert.equal(phoneKey("12"), null);
  assert.equal(leadsCounted([{ action_type: "link_click", value: "40" }, { action_type: "lead", value: "9" }, { action_type: "onsite_conversion.lead_grouped", value: "7" }]), 7);
  assert.equal(leadsCounted([{ action_type: "lead", value: "3" }]), 3);
  assert.equal(leadsCounted(undefined), 0);
});

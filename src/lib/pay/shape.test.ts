import assert from "node:assert/strict";
import { test } from "node:test";
import { agreement, cardAge, cardName, dayAfter, daysBetween, frenchDay, nextMonth, readKey, studioDay, studioHour, whyFailed } from "./shape.ts";
import { flat, isSigned, signatureOf } from "./wire.ts";

// node --test "src/lib/pay/*.test.ts"

test("a request is written the way Stripe reads it", () => {
  assert.deepEqual(flat({ mode: "payment", off_session: true, note: null, gone: undefined, metadata: { invoice: "a&b" }, allowed_payment_method_types: ["card"], line_items: [{ quantity: 1, price_data: { unit_amount: 172463, product_data: { name: "Facture" } } }] }), [
    ["mode", "payment"],
    ["off_session", "true"],
    ["metadata[invoice]", "a&b"],
    ["allowed_payment_method_types[0]", "card"],
    ["line_items[0][quantity]", "1"],
    ["line_items[0][price_data][unit_amount]", "172463"],
    ["line_items[0][price_data][product_data][name]", "Facture"],
  ]);
});

test("only Stripe's own events are believed", () => {
  const now = 1_800_000_000_000;
  const at = now / 1000;
  const body = '{"id":"evt_1"}';
  const good = signatureOf("whsec_a", at, body);
  assert.ok(isSigned("whsec_a", `t=${at},v1=${good}`, body, now));
  // While a secret is being changed, Stripe signs with both.
  assert.ok(isSigned("whsec_a", `t=${at},v1=${"0".repeat(64)},v1=${good}`, body, now));
  assert.ok(!isSigned("whsec_b", `t=${at},v1=${good}`, body, now));
  assert.ok(!isSigned("whsec_a", `t=${at},v1=${good}`, `${body} `, now));
  // The test scheme (v0) proves nothing.
  assert.ok(!isSigned("whsec_a", `t=${at},v0=${good}`, body, now));
  assert.ok(!isSigned("whsec_a", `t=${at},v1=${good}`, body, now + 301_000));
  assert.ok(!isSigned("whsec_a", `v1=${good}`, body, now));
  assert.ok(!isSigned("whsec_a", null, body, now));
  assert.ok(!isSigned("whsec_a", "", body, now));
});

test("the key that was pasted", () => {
  assert.deepEqual(readKey("rk_live_51abcDEF012345"), { live: true });
  assert.deepEqual(readKey("rk_test_51abcDEF012345"), { live: false });
  assert.deepEqual(readKey("sk_test_51abcDEF012345"), { live: false });
  for (const bad of ["sk_live_51abcDEF012345", "pk_live_51abcDEF012345", "whsec_abc", "rk_live_", "bonjour", ""]) assert.ok("problem" in readKey(bad), bad);
});

test("the same day each month", () => {
  assert.equal(nextMonth("2026-12-24", 24), "2027-01-24");
  assert.equal(nextMonth("2027-01-31", 31), "2027-02-28");
  assert.equal(nextMonth("2027-02-28", 31), "2027-03-31");
  assert.equal(nextMonth("2028-01-30", 30), "2028-02-29");
  assert.equal(dayAfter("2026-12-31"), "2027-01-01");
  assert.equal(daysBetween("2026-12-24", "2027-01-02"), 9);
  assert.deepEqual(["1 janv. 2027", "11 janv. 2027"].map(frenchDay), ["1er janv. 2027", "11 janv. 2027"]);
});

test("the studio's day, not the server's", () => {
  assert.equal(studioDay(new Date("2027-01-01T03:00:00Z")), "2026-12-31");
  assert.equal(studioHour(new Date("2027-01-01T14:00:00Z")), 9);
  assert.equal(studioHour(new Date("2027-01-01T05:10:00Z")), 0);
});

test("a card and how long it lasts", () => {
  const card = { brand: "visa", last4: "4242", exp_month: 1, exp_year: 2027 };
  assert.equal(cardName(card, "fr"), "Visa •••• 4242");
  assert.equal(cardName({ ...card, brand: "new_brand" }, "fr"), "Carte •••• 4242");
  assert.equal(cardAge(card, "2027-01-31"), "soon");
  assert.equal(cardAge(card, "2027-02-01"), "expired");
  assert.equal(cardAge(card, "2026-11-30"), "ok");
});

test("a refusal, in plain words", () => {
  assert.match(whyFailed("insufficient_funds").fr, /Fonds insuffisants/);
  assert.match(whyFailed("issuer_not_available").fr, /pas répondu/);
  // Never said aloud: the card was reported stolen.
  assert.equal(whyFailed("stolen_card").fr, whyFailed("generic_decline").fr);
  assert.equal(whyFailed(null).fr, whyFailed("generic_decline").fr);
});

test("what the client accepts names the studio, in both languages", () => {
  const words = agreement("TECHFORM");
  assert.match(words.fr, /TECHFORM/);
  assert.match(words.en, /TECHFORM/);
  assert.ok(words.fr.length <= 1000 && words.en.length <= 1000);
});

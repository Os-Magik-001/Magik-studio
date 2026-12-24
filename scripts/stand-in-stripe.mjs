// Stripe, for local tests (scripts/analytics-stand-in.mjs answers with it). It keeps customers,
// cards, checkout pages, payments and webhook endpoints in the shapes of API version
// 2026-12-16.endive, refuses a parameter that version doesn't know, remembers idempotency keys,
// and plays its events back to the app, signed.
//
// Keys: rk_live_good… / rk_test_good… open one account, rk_live_other… another one; a key with
// "norights" may read but not write; any other key is unknown.
//   /__stripe                 what it holds now; /__stripereset empties it
//   /__stripelost?on=1        the next payment is made, but the connection is cut before the answer
//   /__stripedown?on=1        nothing answers (on=0: it does again)
//   /__stripequiet?on=1       events are kept instead of being sent; /__stripeplay sends them
//   /__stripebad?on=1         keys are no longer accepted
//   /__stripedo?what=refund&pi=pi_…  |  what=dispute&pi=…  |  what=detach&pm=…  |  what=renew&pm=…&last4=1881
//                             something done in the Stripe account itself, or by the bank
// The checkout page offers the cards of Stripe's own documentation: one that works, one that is
// refused later, one without money, one whose bank wants the client there.
import { createHmac } from "node:crypto";

const VERSION = "2026-12-16.endive";
const accounts = {};
const pages = new Map();
const answers = new Map();
let lost = false;
let down = false;
let quiet = false;
let bad = false;
const waiting = [];
export const asked = [];

let n = 0;
const id = (prefix) => `${prefix}_${(++n).toString(36).padStart(6, "0")}${Math.random().toString(36).slice(2, 16)}`;
const CARDS = {
  visa: { brand: "visa", last4: "4242", label: "Visa 4242", then: "ok" },
  mastercard: { brand: "mastercard", last4: "4444", label: "Mastercard 4444", then: "ok" },
  refused: { brand: "visa", last4: "0341", label: "0341 (refused when charged)", then: "generic_decline" },
  broke: { brand: "visa", last4: "9995", label: "9995 (no money)", then: "insufficient_funds" },
  bank: { brand: "visa", last4: "3184", label: "3184 (the bank asks)", then: "authentication_required" },
};
const KNOWN = {
  customers: ["name", "email", "metadata", "preferred_locales", "phone"],
  "checkout/sessions": ["mode", "customer", "allowed_payment_method_types", "locale", "success_url", "cancel_url", "client_reference_id", "metadata", "custom_text", "setup_intent_data", "payment_intent_data", "line_items", "expires_at", "currency", "expand"],
  payment_intents: ["amount", "currency", "customer", "payment_method", "allowed_payment_method_types", "off_session", "confirm", "description", "receipt_email", "metadata", "expand"],
  webhook_endpoints: ["url", "enabled_events", "api_version", "description", "metadata"],
};

// metadata[invoice]=… back into nested values.
function nested(raw) {
  const out = {};
  for (const [name, value] of new URLSearchParams(raw)) {
    const parts = [...name.matchAll(/[^[\]]+/g)].map((m) => m[0]);
    let at = out;
    parts.forEach((p, i) => {
      if (i === parts.length - 1) at[p] = value;
      else at = at[p] ??= /^\d+$/.test(parts[i + 1]) ? [] : {};
    });
  }
  return out;
}
const refuse = (status, message, more = {}) => [status, { error: { type: status === 402 ? "card_error" : "invalid_request_error", message, ...more } }];
const forIntent = (pi) => ({ id: pi.id, object: "payment_intent", amount: pi.amount, currency: pi.currency, customer: pi.customer, status: pi.status, metadata: pi.metadata, created: pi.created, livemode: pi.livemode, last_payment_error: pi.error ?? null });
const sessionOf = (s, open) => ({ id: s.id, object: "checkout.session", mode: s.mode, status: s.status, payment_status: s.mode === "setup" ? "no_payment_required" : s.paid ? "paid" : "unpaid", customer: s.customer, metadata: s.metadata ?? {}, livemode: s.livemode, url: s.status === "open" ? s.url : null, payment_intent: s.intent ?? null, setup_intent: s.setup ? (open ? { id: s.setup.id, status: "succeeded", payment_method: s.setup.method } : s.setup.id) : null });

async function say(account, type, object) {
  const event = { id: id("evt"), object: "event", api_version: VERSION, type, livemode: account.live, created: Math.floor(Date.now() / 1000), data: { object } };
  if (quiet) return waiting.push([account, event]);
  return send(account, event);
}
async function send(account, event) {
  const results = [];
  for (const hook of account.hooks.filter((h) => h.enabled_events.includes(event.type))) {
    const body = JSON.stringify(event);
    const at = Math.floor(Date.now() / 1000);
    const sign = createHmac("sha256", hook.secret).update(`${at}.${body}`).digest("hex");
    const res = await fetch(hook.url, { method: "POST", headers: { "content-type": "application/json", "stripe-signature": `t=${at},v1=${sign},v0=${"0".repeat(64)}` }, body }).then((r) => r.status, (e) => String(e));
    results.push(`${event.type} ${res}`);
  }
  account.said.push(...results);
  return results;
}

function pay(account, pi, method, offSession) {
  const then = CARDS[Object.keys(CARDS).find((k) => CARDS[k].last4 === method.card.last4)]?.then ?? "ok";
  if (then === "ok" || (then === "authentication_required" && !offSession)) {
    pi.status = "succeeded";
    pi.error = null;
    void say(account, "payment_intent.succeeded", forIntent(pi));
    return null;
  }
  pi.status = "requires_payment_method";
  pi.error = then === "authentication_required" ? { code: "authentication_required", decline_code: "authentication_required" } : { code: "card_declined", decline_code: then };
  void say(account, "payment_intent.payment_failed", forIntent(pi));
  return pi.error;
}

export async function stripeCall(req, res, path, q, raw, port, json) {
  if (down) return res.socket.destroy();
  const key = /^Bearer (.+)$/.exec(req.headers.authorization ?? "")?.[1] ?? "";
  const known = /^(rk|sk)_(live|test)_(good|other|norights)/.exec(key);
  if (!known || bad) return json(res, { error: { type: "invalid_request_error", message: `Invalid API Key provided: ${key.slice(0, 8)}****` } }, 401);
  const live = known[2] === "live";
  const account = (accounts[`${known[3] === "other" ? "other" : "good"}-${known[2]}`] ??= { live, customers: {}, methods: {}, intents: {}, hooks: [], said: [] });
  const body = nested(raw);
  asked.push({ method: req.method, path: `${path}${[...q].length ? `?${q}` : ""}`, version: req.headers["stripe-version"], once: req.headers["idempotency-key"] ?? null, raw });
  if (req.headers["stripe-version"] !== VERSION) return json(res, { error: { type: "invalid_request_error", message: "Invalid Stripe API version" } }, 400);
  if (known[3] === "norights" && req.method === "POST") return json(res, { error: { type: "invalid_request_error", message: "The provided key does not have the required permissions for this endpoint" } }, 403);
  const once = req.method === "POST" && req.headers["idempotency-key"];
  const seen = once && answers.get(`${key}${once}`);
  if (seen) return seen.raw === raw ? json(res, seen.out, seen.code) : json(res, { error: { type: "idempotency_error", message: "Keys for idempotent requests can only be used with the same parameters they were first used with." } }, 400);
  const [code, out] = answer(account, req.method, path.replace(/^\/v1\//, "").split("/"), body, q, port);
  if (once && code < 500) answers.set(`${key}${once}`, { raw, code, out });
  if (lost && req.method === "POST" && path === "/v1/payment_intents" && body.amount) {
    lost = false;
    return res.socket.destroy();
  }
  return json(res, out, code);
}

function answer(account, method, [what, one, act, more], body, q, port) {
  const kind = what === "checkout" ? "checkout/sessions" : what;
  if (what === "checkout") [one, act] = [act, more];
  if (method === "POST" && KNOWN[kind] && !one) {
    const stranger = Object.keys(body).find((k) => !KNOWN[kind].includes(k));
    if (stranger) return refuse(400, `Received unknown parameter: ${stranger}`, { code: "parameter_unknown", param: stranger });
  }
  if (what === "account") return [200, { id: "acct_1", charges_enabled: true, settings: { dashboard: { display_name: "Studio de test" } } }];
  if (what === "customers") {
    if (method === "GET" && !one) return [200, { data: Object.values(account.customers).slice(0, 1) }];
    if (method === "GET") return account.customers[one] ? [200, account.customers[one]] : refuse(404, `No such customer: '${one}'`, { code: "resource_missing" });
    const c = { id: id("cus"), object: "customer", ...body, livemode: account.live };
    account.customers[c.id] = c;
    return [200, c];
  }
  if (what === "setup_intents") return [200, { data: [] }];
  if (what === "webhook_endpoints") {
    if (method === "DELETE") {
      account.hooks = account.hooks.filter((h) => h.id !== one);
      return [200, { id: one, deleted: true }];
    }
    if (!/^https?:/.test(body.url ?? "")) return refuse(400, "Invalid URL");
    const h = { id: id("we"), object: "webhook_endpoint", url: body.url, enabled_events: Object.values(body.enabled_events ?? {}), api_version: body.api_version, secret: id("whsec"), livemode: account.live };
    account.hooks.push(h);
    return [200, h];
  }
  if (what === "payment_methods" && act === "detach") {
    const m = account.methods[one];
    if (!m || !m.customer) return refuse(400, "The payment method you provided is not attached to a customer so detachment is impossible.");
    m.customer = null;
    void say(account, "payment_method.detached", { ...m });
    return [200, m];
  }
  if (what === "checkout") {
    if (one) {
      const s = pages.get(one);
      if (!s || s.account !== account) return refuse(404, `No such checkout.session: ${one}`, { code: "resource_missing" });
      if (act !== "expire") return [200, sessionOf(s, true)];
      if (s.status !== "open") return refuse(400, `Only Checkout Sessions with a status in ["open"] can be expired. This Checkout Session has a status of \`${s.status}\`.`);
      s.status = "expired";
      void say(account, "checkout.session.expired", sessionOf(s));
      return [200, sessionOf(s)];
    }
    if (!body.mode || !body.success_url) return refuse(400, "You must provide the mode.", { code: "parameter_missing" });
    if (!account.customers[body.customer]) return refuse(400, `No such customer: '${body.customer}'`, { code: "resource_missing", param: "customer" });
    if (body.mode === "payment" && !body.line_items?.[0]?.price_data?.unit_amount) return refuse(400, "line_items is required.");
    if (body.expires_at && Number(body.expires_at) - Date.now() / 1000 < 1790) return refuse(400, "expires_at must be at least 30 minutes from Checkout Session creation.");
    const s = { ...body, id: id(account.live ? "cs_live" : "cs_test"), status: "open", livemode: account.live, account };
    s.url = `http://127.0.0.1:${port}/checkout.stripe.com/c/pay/${s.id}`;
    pages.set(s.id, s);
    return [200, sessionOf(s)];
  }
  if (what === "payment_intents") {
    if (method === "GET") {
      const from = Number(q.get("created[gte]") ?? 0);
      return [200, { data: Object.values(account.intents).filter((p) => p.customer === q.get("customer") && p.created >= from).map(forIntent) }];
    }
    if (act === "cancel") {
      account.intents[one].status = "canceled";
      return [200, forIntent(account.intents[one])];
    }
    if (!body.amount) return refuse(400, "Missing required param: amount.", { code: "parameter_missing", param: "amount" });
    if (Number(body.amount) < 50) return refuse(400, "Amount must be at least $0.50 cad", { code: "amount_too_small" });
    const m = account.methods[body.payment_method];
    if (!m || m.customer !== body.customer) return refuse(400, "The customer does not have a payment method with that ID.", { code: "resource_missing", param: "payment_method" });
    const pi = { id: id("pi"), amount: Number(body.amount), currency: body.currency, customer: body.customer, metadata: body.metadata ?? {}, created: Math.floor(Date.now() / 1000), livemode: account.live, receipt_email: body.receipt_email, description: body.description };
    account.intents[pi.id] = pi;
    const error = pay(account, pi, m, body.off_session === "true");
    return error ? refuse(402, "Your card was declined.", { ...error, payment_intent: forIntent(pi) }) : [200, forIntent(pi)];
  }
  return refuse(404, `Unrecognized request URL (${method}: /v1/${what})`);
}

// Stripe's own page, as plain as can be.
export async function stripePage(req, res, path, q) {
  const s = pages.get(path.split("/").pop());
  if (!s) { res.writeHead(404); return res.end("No such page"); }
  const card = CARDS[q.get("card")];
  if (s.status !== "open") { res.writeHead(200, { "content-type": "text/html; charset=utf-8" }); return res.end("<h1>This page has ended</h1>"); }
  let said = "";
  if (card) {
    const { account } = s;
    const method = { id: id("pm"), object: "payment_method", type: "card", customer: s.mode === "setup" ? s.customer : null, card: { brand: card.brand, last4: card.last4, exp_month: 12, exp_year: 2030 } };
    if (s.mode === "setup") {
      account.methods[method.id] = method;
      s.setup = { id: id("seti"), method };
      s.status = "complete";
    } else {
      const pi = (account.intents[s.intent] ??= { id: id("pi"), amount: Number(s.line_items[0].price_data.unit_amount), currency: s.line_items[0].price_data.currency, customer: s.customer, metadata: s.payment_intent_data?.metadata ?? {}, created: Math.floor(Date.now() / 1000), livemode: account.live });
      delete account.intents.undefined;
      account.intents[pi.id] = pi;
      s.intent = pi.id;
      if (pay(account, pi, method, false)) said = "<p id=no>Your card was declined.</p>";
      else { s.paid = true; s.status = "complete"; }
    }
    if (s.status === "complete") {
      await say(account, "checkout.session.completed", sessionOf(s));
      res.writeHead(302, { location: s.success_url.replace("{CHECKOUT_SESSION_ID}", s.id) });
      return res.end();
    }
  }
  const amount = s.mode === "payment" ? `${(Number(s.line_items[0].price_data.unit_amount) / 100).toFixed(2)} ${s.line_items[0].price_data.currency.toUpperCase()} · ${s.line_items[0].price_data.product_data.name}` : (s.custom_text?.submit?.message ?? "");
  res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
  return res.end(`<!doctype html><meta name=viewport content="width=device-width"><title>Checkout</title><body style="font:16px system-ui;max-width:480px;margin:40px auto;padding:0 16px"><h1>${s.mode === "setup" ? "Save a card" : "Pay"}</h1><p>${amount.replace(/</g, "&lt;")}</p>${said}${Object.entries(CARDS).map(([k, c]) => `<p><a id=${k} href="?card=${k}">${c.label}</a></p>`).join("")}<p><a id=cancel href="${s.cancel_url}">Back</a></p>`);
}

export async function stripeControl(host, q) {
  const on = q.get("on") === "1";
  if (host === "__stripelost") return { lost: (lost = on) };
  if (host === "__stripedown") return { down: (down = on) };
  if (host === "__stripebad") return { bad: (bad = on) };
  if (host === "__stripequiet") return { quiet: (quiet = on) };
  if (host === "__stripeplay") {
    const kept = waiting.splice(0);
    const said = [];
    // Twice, as Stripe does now and then.
    for (const [account, event] of kept) said.push(...(await send(account, event)), ...(await send(account, event)));
    return said;
  }
  if (host === "__stripeasked") return asked.splice(0);
  if (host === "__stripereset") {
    for (const k of Object.keys(accounts)) delete accounts[k];
    pages.clear();
    answers.clear();
    waiting.length = 0;
    lost = down = quiet = bad = false;
    return { empty: true };
  }
  if (host === "__stripedo") {
    for (const account of Object.values(accounts)) {
      const pi = account.intents[q.get("pi")];
      const pm = account.methods[q.get("pm")];
      if (q.get("what") === "refund" && pi) return send(account, { id: id("evt"), type: "charge.refunded", livemode: account.live, data: { object: { id: id("ch"), payment_intent: pi.id, refunded: true } } });
      if (q.get("what") === "dispute" && pi) return send(account, { id: id("evt"), type: "charge.dispute.created", livemode: account.live, data: { object: { id: id("dp"), payment_intent: pi.id } } });
      if (q.get("what") === "detach" && pm) { pm.customer = null; return send(account, { id: id("evt"), type: "payment_method.detached", livemode: account.live, data: { object: pm } }); }
      if (q.get("what") === "renew" && pm) { pm.card = { ...pm.card, last4: q.get("last4") ?? "1881", exp_year: 2034 }; return send(account, { id: id("evt"), type: "payment_method.automatically_updated", livemode: account.live, data: { object: pm } }); }
    }
    return { error: "nothing by that name" };
  }
  return Object.fromEntries(Object.entries(accounts).map(([k, a]) => [k, { ...a, pages: [...pages.values()].filter((p) => p.account === a).map((p) => sessionOf(p)) }]));
}

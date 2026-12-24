import "server-only";
import { l, type L } from "@/lib/i18n";
import { makeInvoice } from "@/lib/invoice-make";
import { formatMoney } from "@/lib/onboarding";
import { createPlatformClient, type Db } from "@/lib/supabase/admin";
import { scopedClient } from "@/lib/supabase/agency";
import { cardName, daysBetween, nextMonth, SMALLEST, studioDay, studioHour, whyFailed } from "./shape";
import { cardRow, customerOf, longDay, nameOf, tellManagers, tellPayer, type Payer } from "./cards";
import { UNREACHED, logged, stripe, stripeLink, type StripeLink } from "./stripe";

// Charging an invoice, once. The charge is written down before Stripe is asked, and the database
// takes one open charge per invoice; its id names the request, so asking Stripe again after a cut
// connection gives the first answer back. What stays without an answer is looked up by the timer.

const CHARGE = "id, client_id, invoice_id, way, status, amount_cents, currency, live, customer_id, payment_method_id, intent_id, session_id, started_by, created_at, invoices(number, status, bill_to)";
const chargeRow = async (db: Db, id: string) => (await db.from("card_charges").select(CHARGE).eq("id", id).maybeSingle()).data;
type Charge = NonNullable<Awaited<ReturnType<typeof chargeRow>>>;

type Intent = { id: string; status: string; metadata?: { charge?: string }; last_payment_error?: { code?: string; decline_code?: string } | null };
type Session = { id: string; url: string | null; status: string; mode: string; payment_status: string; payment_intent: string | null; metadata?: { charge?: string; client?: string } };

const PAYING = l("A payment is already under way for this invoice.", "Un paiement est déjà en cours pour cette facture.");
const GONE = l("This invoice is already paid, or was replaced.", "Cette facture est déjà payée, ou a été remplacée.");

// "tried": it went through in test mode. "refused": the bank said no, and the reason is kept with
// the charge, where the screens read it.
export type Outcome = { state: "paid" | "tried" | "waiting" | "refused" } | { problem: L };

// ---------------------------------------------------------------- how it ended

type End = { paid: true; intent: string | null } | { paid: false; problem: string; intent?: string | null; quiet?: boolean };

// Writes how a charge ended and tells who needs to know. Called again with the same news (the
// answer, then Stripe's own word, then the timer), it does nothing more.
async function settle(agencyId: string, id: string, end: End) {
  const db = scopedClient(agencyId);
  const charge = await chargeRow(db, id);
  if (!charge || charge.status === "paid" || charge.status === "refunded") return;
  const at = new Date().toISOString();
  const [name, row] = await Promise.all([nameOf(db, charge.client_id), cardRow(db, charge.client_id, charge.live)]);
  const invoice = charge.invoices?.number ?? "";
  const on = (lang: "fr" | "en") => (charge.way === "card" && row?.payment_method_id === charge.payment_method_id && row.last4 ? ` · ${cardName(row, lang)}` : "");

  if (end.paid) {
    // The invoice first: stopped halfway, the charge is still open and this runs again.
    if (charge.live) {
      const { error } = await db.from("invoices").update({ status: "paid", paid_at: at }).eq("id", charge.invoice_id).neq("status", "paid");
      if (error) throw new Error(error.message);
    }
    const { data: closed, error } = await db.from("card_charges").update({ status: "paid", problem: null, intent_id: end.intent ?? charge.intent_id, done_at: at }).eq("id", id).in("status", ["open", "failed", "cancelled"]).select("id");
    if (error?.code === "23505") {
      // Two payments went through for one invoice: only a person can give one back. Said once.
      const { data: first } = await db.from("card_charges").update({ problem: "paid_twice", intent_id: end.intent ?? charge.intent_id, done_at: at }).eq("id", id).or("problem.is.null,problem.neq.paid_twice").select("id");
      if (!first?.length) return;
      console.error("[pay] paid twice", id);
      await tellManagers(db, charge.client_id, "payment_twice", (fr) => ({ title: fr ? `Facture ${invoice} payée deux fois` : `Invoice ${invoice} was paid twice`, body: fr ? `${name}. Remboursez un des deux paiements dans Stripe.` : `${name}. Refund one of the two payments in Stripe.` }));
      return;
    }
    if (error) throw new Error(error.message);
    if (!closed.length || !charge.live) return;
    await tellPayer(db, charge.client_id, "payment_paid", (fr) => {
      const lang = fr ? "fr" : "en";
      return { title: fr ? `Paiement reçu : ${formatMoney(charge.amount_cents, charge.currency, lang)}` : `Payment received: ${formatMoney(charge.amount_cents, charge.currency, lang)}`, body: `${fr ? "Facture" : "Invoice"} ${invoice}${on(lang)}` };
    });
    await tellManagers(db, charge.client_id, "payment_paid", (fr) => ({ title: fr ? `${name} : ${formatMoney(charge.amount_cents, charge.currency, "fr")} reçus` : `${name}: ${formatMoney(charge.amount_cents, charge.currency, "en")} received`, body: `${fr ? "Facture" : "Invoice"} ${invoice}${on(fr ? "fr" : "en")}` }), charge.started_by);
    return;
  }

  const { data: closed, error } = await db.from("card_charges").update({ status: end.quiet ? "cancelled" : "failed", problem: end.problem.slice(0, 80), intent_id: end.intent ?? charge.intent_id, done_at: at }).eq("id", id).eq("status", "open").select("id");
  if (error) throw new Error(error.message);
  if (!closed.length || end.quiet || !charge.live) return;
  // What the studio has to fix is not the client's to hear.
  if (!["key", "refused", "unreachable"].includes(end.problem)) {
    await tellPayer(db, charge.client_id, "payment_failed", (fr) => ({ title: fr ? `Votre paiement n'a pas passé : facture ${invoice}` : `Your payment didn't go through: invoice ${invoice}`, body: `${whyFailed(end.problem)[fr ? "fr" : "en"]} ${fr ? "Changez de carte ou payez la facture dans Documents." : "Change your card, or pay the invoice in Documents."}` }));
  }
  await tellManagers(db, charge.client_id, "payment_failed", (fr) => ({ title: fr ? `Prélèvement refusé : ${name}` : `Charge refused: ${name}`, body: `${invoice} · ${whyFailed(end.problem)[fr ? "fr" : "en"]}` }), charge.started_by);
}

const reasonOf = (e: { code?: string; decline_code?: string } | null | undefined) => (e?.code === "authentication_required" ? e.code : (e?.decline_code ?? e?.code ?? "declined"));

// What an intent says of the charge it was made for. true: it is over.
async function settleBy(agencyId: string, id: string, intent: Intent) {
  if (intent.status === "succeeded") await settle(agencyId, id, { paid: true, intent: intent.id });
  else if (intent.status === "processing") return false;
  else await settle(agencyId, id, { paid: false, problem: reasonOf(intent.last_payment_error), intent: intent.id });
  return true;
}

// ---------------------------------------------------------------- the studio charges the card

// Asks Stripe. The same charge always sends the very same request.
async function push(agencyId: string, link: StripeLink, charge: Charge): Promise<"over" | "waiting"> {
  const email = (charge.invoices?.bill_to as { email?: string | null } | null)?.email;
  let res;
  try {
    res = await stripe<Intent>(link.key, "/payment_intents", {
      once: `charge-${charge.id}`,
      timeout: 40_000,
      fields: {
        amount: charge.amount_cents,
        currency: charge.currency.toLowerCase(),
        customer: charge.customer_id,
        payment_method: charge.payment_method_id,
        allowed_payment_method_types: ["card"],
        off_session: true,
        confirm: true,
        description: charge.invoices?.number,
        receipt_email: email && /^\S+@\S+\.\S+$/.test(email) ? email : undefined,
        metadata: { charge: charge.id, invoice: charge.invoices?.number, client: charge.client_id },
      },
    });
  } catch {
    // No answer: charged or not, nobody knows yet. It stays open and the timer finds out.
    return "waiting";
  }
  if (res.ok && res.body) {
    // Nobody is there to answer the bank: a payment waiting for that is a refusal.
    if (res.body.status === "requires_action") {
      await stripe(link.key, `/payment_intents/${res.body.id}/cancel`, { fields: {} }).catch(() => null);
      await settle(agencyId, charge.id, { paid: false, problem: "authentication_required", intent: res.body.id });
      return "over";
    }
    return (await settleBy(agencyId, charge.id, res.body)) ? "over" : "waiting";
  }
  const error = res.body?.error;
  if (res.status === 402) {
    await settle(agencyId, charge.id, { paid: false, problem: reasonOf(error), intent: error?.payment_intent?.id });
    return "over";
  }
  logged("charge", res);
  // Busy, or in trouble: asked again later under the same name.
  if (res.status === 409 || res.status === 429 || res.status >= 500) return "waiting";
  await settle(agencyId, charge.id, { paid: false, problem: res.status === 401 || res.status === 403 ? "key" : "refused" });
  return "over";
}

const invoiceRow = async (db: Db, id: string) => (await db.from("invoices").select("id, client_id, number, status, total_cents, currency").eq("id", id).maybeSingle()).data;
const payable = (invoice: { status: string } | null) => invoice?.status === "issued" || invoice?.status === "sent";

// Charges an invoice to the client's card. `by`: the manager who pressed the button, null for the
// timer.
export async function chargeInvoice(agencyId: string, invoiceId: string, by: string | null): Promise<Outcome> {
  const link = await stripeLink(agencyId);
  if (!link) return { problem: l("Link Stripe first, in Payments.", "Reliez d'abord Stripe, dans Paiements.") };
  const db = scopedClient(agencyId);
  const invoice = await invoiceRow(db, invoiceId);
  if (!invoice || !payable(invoice)) return { problem: GONE };
  if (invoice.total_cents < SMALLEST) return { problem: l("Stripe doesn't charge less than 50 cents.", "Stripe ne prélève pas moins de 50 cents.") };
  const card = await cardRow(db, invoice.client_id, link.live);
  if (!card?.payment_method_id || !card.customer_id) return { problem: l("This client has no card yet.", "Ce client n'a pas encore de carte.") };
  // The client may have left Stripe's page open to pay this same invoice: it closes first.
  if (!(await stopPaying(agencyId, { invoice: invoiceId }))) return { problem: payable(await invoiceRow(db, invoiceId)) ? PAYING : GONE };
  const { data: made, error } = await db
    .from("card_charges")
    .insert({ client_id: invoice.client_id, invoice_id: invoice.id, way: "card", amount_cents: invoice.total_cents, currency: invoice.currency, live: link.live, customer_id: card.customer_id, payment_method_id: card.payment_method_id, started_by: by })
    .select(CHARGE)
    .single();
  if (error?.code === "23505") return { problem: PAYING };
  if (error) {
    console.error("[pay] charge", error.message);
    return { problem: l("Couldn't start the charge. Nothing was charged.", "Impossible de lancer le prélèvement. Rien n'a été prélevé.") };
  }
  if ((await push(agencyId, link, made)) === "waiting") return { state: "waiting" };
  const { data: end } = await db.from("card_charges").select("status, problem").eq("id", made.id).single();
  if (end?.status === "paid") return { state: link.live ? "paid" : "tried" };
  return { state: "refused" };
}

// ---------------------------------------------------------------- the client pays on Stripe's page

export async function payPage(agencyId: string, payer: Payer, invoiceId: string, back: { done: string; cancel: string }): Promise<{ url: string } | { problem: L }> {
  const link = await stripeLink(agencyId);
  const db = scopedClient(agencyId);
  const invoice = link && (await invoiceRow(db, invoiceId));
  if (!link || !invoice || invoice.client_id !== payer.clientId || !payable(invoice)) return { problem: GONE };
  if (invoice.total_cents < SMALLEST) return { problem: GONE };
  try {
    const customer = await customerOf(db, link, payer);
    if (!customer) return { problem: UNREACHED };
    // A page opened before and left: it closes, a new one opens.
    if (!(await stopPaying(agencyId, { invoice: invoiceId }))) return { problem: payable(await invoiceRow(db, invoiceId)) ? PAYING : GONE };
    const { data: made, error } = await db
      .from("card_charges")
      .insert({ client_id: invoice.client_id, invoice_id: invoice.id, way: "page", amount_cents: invoice.total_cents, currency: invoice.currency, live: link.live, customer_id: customer, started_by: payer.userId })
      .select("id")
      .single();
    if (error) return { problem: error.code === "23505" ? PAYING : UNREACHED };
    const about = { charge: made.id, invoice: invoice.number, client: invoice.client_id };
    const page = await stripe<Session>(link.key, "/checkout/sessions", {
      once: `page-${made.id}`,
      fields: {
        mode: "payment",
        customer,
        allowed_payment_method_types: ["card"],
        locale: payer.lang === "fr" ? "fr-CA" : "en",
        line_items: [{ quantity: 1, price_data: { currency: invoice.currency.toLowerCase(), unit_amount: invoice.total_cents, product_data: { name: `${payer.lang === "fr" ? "Facture" : "Invoice"} ${invoice.number}` } } }],
        success_url: back.done,
        cancel_url: back.cancel,
        client_reference_id: invoice.client_id,
        metadata: about,
        payment_intent_data: { description: invoice.number, receipt_email: payer.email, metadata: about },
        // An hour to pay, then the page closes by itself.
        expires_at: Math.floor(Date.now() / 1000) + 3600,
      },
    }).catch(() => null);
    if (!page?.ok || !page.body?.url) {
      if (page) logged("pay page", page);
      // Nobody was given its address: nobody can pay on it.
      await settle(agencyId, made.id, { paid: false, problem: "unreachable", quiet: true });
      return { problem: UNREACHED };
    }
    await db.from("card_charges").update({ session_id: page.body.id }).eq("id", made.id);
    return { url: page.body.url };
  } catch (e) {
    console.error("[pay] pay page", e instanceof Error ? e.message : e);
    return { problem: UNREACHED };
  }
}

const readSession = async (link: StripeLink, id: string) => (await stripe<Session>(link.key, `/checkout/sessions/${encodeURIComponent(id)}`)).body;

// What Stripe's page says of the payment made on it. true: it is over.
export async function settlePage(agencyId: string, link: StripeLink, sessionId: string): Promise<boolean> {
  const session = await readSession(link, sessionId);
  const id = session?.metadata?.charge;
  if (!session || session.mode !== "payment" || !id) return false;
  if (session.status === "complete" && session.payment_status === "paid") await settle(agencyId, id, { paid: true, intent: session.payment_intent });
  else if (session.status === "expired") await settle(agencyId, id, { paid: false, problem: "expired", quiet: true });
  else return false;
  return true;
}

// Closes the pages left open to pay an invoice (or any of a client's, or all of them), so that
// nothing else is paid on them. false: a payment is under way, or just went through.
export async function stopPaying(agencyId: string, what: { invoice: string } | { client: string } | { all: true }): Promise<boolean> {
  const db = scopedClient(agencyId);
  const open = db.from("card_charges").select("id, way, session_id, live").eq("status", "open");
  const { data } = await ("invoice" in what ? open.eq("invoice_id", what.invoice) : "client" in what ? open.eq("client_id", what.client) : open);
  if (!data?.length) return true;
  const link = await stripeLink(agencyId);
  for (const charge of data) {
    if (charge.way === "card" || !link || link.live !== charge.live) return false;
    if (charge.session_id) {
      const closed = await stripe(link.key, `/checkout/sessions/${charge.session_id}/expire`, { fields: {} }).catch(() => null);
      // Not open any more: paid, or closed already.
      if (!closed?.ok && !(closed && (await settlePage(agencyId, link, charge.session_id).catch(() => false)))) return false;
    }
    await settle(agencyId, charge.id, { paid: false, problem: "expired", quiet: true });
    if ((await db.from("card_charges").select("status").eq("id", charge.id).single()).data?.status === "paid") return false;
  }
  return true;
}

// Before the studio changes account, or mode: what is open is closed with the key that opened it.
// A key Stripe no longer takes can't be asked anything: what was open is let go.
export async function letGo(agencyId: string): Promise<boolean> {
  const link = await stripeLink(agencyId);
  if (!link || (await stopPaying(agencyId, { all: true }).catch(() => false))) return true;
  const known = await stripe(link.key, "/customers?limit=1").catch(() => null);
  if (known?.status !== 401) return false;
  const { error } = await scopedClient(agencyId).from("card_charges").update({ status: "cancelled", problem: "key", done_at: new Date().toISOString() }).eq("status", "open");
  return !error;
}

// ---------------------------------------------------------------- Stripe's own word

type StripeEvent = { type: string; livemode: boolean; data: { object: Record<string, unknown> } };

export async function chargeEvent(agencyId: string, link: StripeLink, event: StripeEvent) {
  const db = scopedClient(agencyId);
  const it = event.data.object as { id: string; metadata?: { charge?: string }; status?: string; payment_intent?: string | null; refunded?: boolean };
  if (event.type === "payment_intent.succeeded" || event.type === "payment_intent.payment_failed") {
    const id = it.metadata?.charge;
    const charge = id ? await chargeRow(db, id) : null;
    // On Stripe's page a refusal isn't the end: the client tries another card there.
    if (charge && (event.type === "payment_intent.succeeded" || charge.way === "card")) await settleBy(agencyId, charge.id, it as Intent);
    return;
  }
  const { data: charge } = it.payment_intent ? await db.from("card_charges").select("id, client_id, invoices(number)").eq("intent_id", it.payment_intent).maybeSingle() : { data: null };
  if (!charge) return;
  if (event.type === "charge.refunded" && it.refunded) await db.from("card_charges").update({ status: "refunded" }).eq("id", charge.id).eq("status", "paid");
  if (event.type === "charge.dispute.created" && link.live) {
    const name = await nameOf(db, charge.client_id);
    await tellManagers(db, charge.client_id, "payment_dispute", (fr) => ({ title: fr ? `${name} conteste un paiement` : `${name} disputes a payment`, body: fr ? `Facture ${charge.invoices?.number}. Répondez dans Stripe avant la date limite.` : `Invoice ${charge.invoices?.number}. Answer in Stripe before the deadline.` }));
  }
}

// ---------------------------------------------------------------- the timer

// A charge left without an answer. Stripe is asked whether it made it; if it never heard of it,
// it is sent again under the same name (Stripe remembers names for a day).
async function findOut(agencyId: string, link: StripeLink, charge: Charge) {
  if (charge.way === "page") {
    if (!charge.session_id) return settle(agencyId, charge.id, { paid: false, problem: "expired", quiet: true });
    return void (await settlePage(agencyId, link, charge.session_id));
  }
  const since = Math.floor(Date.parse(charge.created_at) / 1000) - 60;
  const made = await stripe<{ data: Intent[] }>(link.key, `/payment_intents?customer=${charge.customer_id}&created[gte]=${since}&limit=100`);
  if (!made.ok || !made.body) return logged("look up", made);
  const intent = made.body.data.find((i) => i.metadata?.charge === charge.id);
  if (intent) return void (await settleBy(agencyId, charge.id, intent));
  if (Date.now() - Date.parse(charge.created_at) > 20 * 3_600_000) return settle(agencyId, charge.id, { paid: false, problem: "unreachable" });
  await push(agencyId, link, charge);
}

// The months that are due: the invoice is made, charged, and the next month is set. Each step can
// be done again without doing it twice, so a run cut short is finished by the next one.
async function monthsDue(agencyId: string, today: string) {
  const db = scopedClient(agencyId);
  const { data } = await db.from("client_cards").select("client_id, monthly_pack_id, monthly_cents, monthly_day, next_on").eq("monthly", true).eq("live", true).lte("next_on", today).order("next_on").limit(40);
  for (const due of data ?? []) {
    const { next_on: on, monthly_cents: cents, monthly_day: day } = due;
    if (!on || !cents || !day) continue;
    const move = async (to: string) => void (await db.from("client_cards").update({ next_on: to }).eq("client_id", due.client_id).eq("live", true).eq("monthly", true).eq("next_on", on));
    try {
      // Out of service for days: nobody expects this charge any more. A manager decides.
      if (daysBetween(on, today) > 5) {
        let to = on;
        while (to <= today) to = nextMonth(to, day);
        await move(to);
        const name = await nameOf(db, due.client_id);
        await tellManagers(db, due.client_id, "payment_failed", (fr) => ({ title: fr ? `Prélèvement non fait : ${name}` : `Charge not made: ${name}`, body: fr ? `Celui du ${longDay(on, "fr")} n'a pas pu partir. Prochain : ${longDay(to, "fr")}.` : `The one of ${longDay(on, "en")} couldn't go. Next: ${longDay(to, "en")}.` }));
        continue;
      }
      const invoice = await makeInvoice(agencyId, due.client_id, null, { on, cents, packId: due.monthly_pack_id });
      if ("problem" in invoice) {
        console.error("[pay] month", due.client_id, invoice.problem.en);
        continue;
      }
      const tried = async () => !!(await db.from("card_charges").select("id").eq("invoice_id", invoice.id).limit(1).maybeSingle()).data;
      if (!(await tried()) && payable(await invoiceRow(db, invoice.id))) {
        const sent = await chargeInvoice(agencyId, invoice.id, null);
        // Refused, the client and the managers have been told. Never sent, the next run tries again.
        if ("problem" in sent && !(await tried())) {
          console.error("[pay] month", invoice.number, sent.problem.en);
          continue;
        }
      }
      await move(nextMonth(on, day));
    } catch (e) {
      console.error("[pay] month", due.client_id, e instanceof Error ? e.message : e);
    }
  }
}

// Every studio with a Stripe account, every fifteen minutes (vercel.json): the charges without an
// answer, then from nine in the morning the months that are due.
export async function runPayments(now = new Date()) {
  const { data: studios } = await createPlatformClient().from("stripe_links").select("agency_id");
  for (const { agency_id: agencyId } of studios ?? []) {
    try {
      const link = await stripeLink(agencyId);
      if (!link) continue;
      const { data: open } = await scopedClient(agencyId).from("card_charges").select(CHARGE).eq("status", "open").eq("live", link.live).lt("created_at", new Date(now.getTime() - 2 * 60_000).toISOString()).order("created_at").limit(50);
      for (const charge of open ?? []) await findOut(agencyId, link, charge).catch((e) => console.error("[pay] look up", charge.id, e instanceof Error ? e.message : e));
      if (link.live && studioHour(now) >= 9) await monthsDue(agencyId, studioDay(now));
    } catch (e) {
      console.error("[pay] studio", agencyId, e instanceof Error ? e.message : e);
    }
  }
}

// ---------------------------------------------------------------- for the screens

// `busy`: the bank is being asked. A page the client opened to pay isn't: it closes by itself, or
// when the studio charges the card.
export type LastCharge = { status: "open" | "paid" | "failed" | "cancelled" | "refunded"; busy: boolean; problem: string | null };

// The latest thing that happened to each invoice.
export async function lastCharges(agencyId: string, live: boolean, invoiceIds: string[]): Promise<Map<string, LastCharge>> {
  const last = new Map<string, LastCharge>();
  if (!invoiceIds.length) return last;
  const { data } = await scopedClient(agencyId).from("card_charges").select("invoice_id, status, way, problem, created_at").eq("live", live).in("invoice_id", invoiceIds).neq("status", "cancelled").order("created_at");
  for (const c of data ?? []) last.set(c.invoice_id, { status: c.status as LastCharge["status"], busy: c.status === "open" && c.way === "card", problem: c.problem });
  return last;
}

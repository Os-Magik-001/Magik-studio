import "server-only";
import { l, type L, type Lang } from "@/lib/i18n";
import { formatMoney } from "@/lib/onboarding";
import { totals, readTaxes } from "@/lib/invoices";
import { tell, type Words } from "@/lib/notify";
import type { Db } from "@/lib/supabase/admin";
import { scopedClient } from "@/lib/supabase/agency";
import { agreement, cardAge, cardName, frenchDay, studioDay, type CardLook } from "./shape";
import { UNREACHED, logged, stripe, stripeLink, type StripeLink } from "./stripe";

// The clients' cards. A card is typed on Stripe's own page; what comes back is its name at Stripe,
// its brand, its last four digits and its date. Every function expects the caller to have checked
// who asks.

const ROW = "client_id, live, asked_at, customer_id, payment_method_id, brand, last4, exp_month, exp_year, added_at, agreed_name, agreed_at, monthly, monthly_pack_id, monthly_cents, monthly_day, next_on";

export async function cardRow(db: Db, clientId: string, live: boolean) {
  const { data } = await db.from("client_cards").select(ROW).eq("client_id", clientId).eq("live", live).maybeSingle();
  return data;
}
export type CardRow = NonNullable<Awaited<ReturnType<typeof cardRow>>>;

// What a screen shows of a card.
export type CardView = CardLook & { age: "ok" | "soon" | "expired"; monthly: { cents: number; on: string } | null };

const view = (row: CardRow | null): CardView | null =>
  row?.payment_method_id
    ? {
        brand: row.brand,
        last4: row.last4,
        exp_month: row.exp_month,
        exp_year: row.exp_year,
        age: cardAge(row, studioDay()),
        monthly: row.monthly && row.monthly_cents && row.next_on ? { cents: row.monthly_cents, on: row.next_on } : null,
      }
    : null;

// For a client's own screens: null when the studio takes no card. While a studio tries Stripe out,
// only the clients a manager asked see anything.
export async function clientPay(agencyId: string, clientId: string): Promise<{ link: StripeLink; card: CardView | null; asked: boolean } | null> {
  const link = await stripeLink(agencyId);
  if (!link) return null;
  const row = await cardRow(scopedClient(agencyId), clientId, link.live);
  if (!link.live && !row?.asked_at) return null;
  return { link, card: view(row), asked: !!row?.asked_at };
}

// Every client's card, for the studio's lists.
export async function cardsOf(agencyId: string, live: boolean) {
  const { data } = await scopedClient(agencyId).from("client_cards").select(ROW).eq("live", live).limit(2000);
  return new Map((data ?? []).map((row) => [row.client_id, { row, card: view(row) }]));
}

// ---------------------------------------------------------------- who hears about it

export type PayNews = "payment_card" | "payment_ask" | "payment_paid" | "payment_failed" | "payment_monthly" | "payment_off" | "payment_dispute" | "payment_twice";
const PERSON = "id, preferences, paused_at";

export async function tellManagers(db: Db, clientId: string, kind: PayNews, words: Words, except: string | null = null) {
  const { data } = await db.from("profiles").select(PERSON).eq("role", "admin");
  await tell(db, (data ?? []).filter((p) => p.id !== except), { kind, client_id: clientId }, words);
}
export async function tellPayer(db: Db, clientId: string, kind: PayNews, words: Words) {
  const { data } = await db.from("profiles").select(PERSON).eq("role", "client").eq("client_id", clientId);
  await tell(db, data, { kind, client_id: clientId }, words);
}

export async function nameOf(db: Db, clientId: string) {
  const { data } = await db.from("clients").select("name").eq("id", clientId).maybeSingle();
  return data?.name ?? "";
}

// ---------------------------------------------------------------- the client gives their card

export type Payer = { clientId: string; userId: string; name: string; email: string; ip: string | null; lang: Lang; studio: string };

// Who the client is at Stripe, made the first time.
export async function customerOf(db: Db, link: StripeLink, payer: Payer): Promise<string | null> {
  const row = await cardRow(db, payer.clientId, link.live);
  if (row?.customer_id) return row.customer_id;
  const made = await stripe<{ id: string }>(link.key, "/customers", {
    fields: { name: (await nameOf(db, payer.clientId)).slice(0, 256), email: payer.email, preferred_locales: [payer.lang === "fr" ? "fr-CA" : "en"], metadata: { client: payer.clientId } },
  });
  if (!made.ok || !made.body?.id) {
    logged("customer", made);
    return null;
  }
  await db.from("client_cards").upsert({ client_id: payer.clientId, live: link.live }, { onConflict: "agency_id,client_id,live", ignoreDuplicates: true });
  await db.from("client_cards").update({ customer_id: made.body.id }).eq("client_id", payer.clientId).eq("live", link.live).is("customer_id", null);
  // Two windows at once: whoever was written first stays.
  return (await cardRow(db, payer.clientId, link.live))?.customer_id ?? null;
}

// Stripe's page to type the card on. What the client accepted is written down first.
export async function cardPage(agencyId: string, payer: Payer, back: { done: string; cancel: string }): Promise<{ url: string } | { problem: L }> {
  const link = await stripeLink(agencyId);
  if (!link) return { problem: l("The studio doesn't take cards here yet.", "Le studio ne prend pas encore les cartes ici.") };
  const db = scopedClient(agencyId);
  try {
    const customer = await customerOf(db, link, payer);
    if (!customer) return { problem: UNREACHED };
    const at = new Date().toISOString();
    const words = agreement(payer.studio)[payer.lang];
    const { error } = await db
      .from("client_cards")
      .update({ agreed_text: words, agreed_name: payer.name.slice(0, 200), agreed_by: payer.userId, agreed_at: at, agreed_ip: payer.ip?.slice(0, 60) ?? null })
      .eq("client_id", payer.clientId)
      .eq("live", link.live);
    if (error) throw new Error(error.message);
    const page = await stripe<{ url: string }>(link.key, "/checkout/sessions", {
      fields: {
        mode: "setup",
        customer,
        allowed_payment_method_types: ["card"],
        locale: payer.lang === "fr" ? "fr-CA" : "en",
        success_url: back.done,
        cancel_url: back.cancel,
        client_reference_id: payer.clientId,
        metadata: { client: payer.clientId },
        custom_text: { submit: { message: words } },
        setup_intent_data: { metadata: { client: payer.clientId, agreed_by: payer.name.slice(0, 200), agreed_at: at } },
      },
    });
    if (!page.ok || !page.body?.url) {
      logged("card page", page);
      return { problem: UNREACHED };
    }
    return { url: page.body.url };
  } catch (e) {
    console.error("[pay] card page", e instanceof Error ? e.message : e);
    return { problem: UNREACHED };
  }
}

type Method = { id: string; customer: string | null; card?: { brand: string; last4: string; exp_month: number; exp_year: number } };
type SetupSession = { mode: string; status: string; customer: string | null; livemode: boolean; metadata?: { client?: string }; setup_intent?: { status: string; payment_method?: Method | null } | null };

// Stripe's page is done: the card it took is the client's. Read from Stripe itself, by the
// client's return and by Stripe's own word, whichever comes first.
export async function keepCard(agencyId: string, link: StripeLink, sessionId: string): Promise<boolean> {
  const { ok, body, status } = await stripe<SetupSession>(link.key, `/checkout/sessions/${encodeURIComponent(sessionId)}?expand[]=setup_intent.payment_method`);
  if (!ok || !body) {
    logged("card", { status, body });
    return false;
  }
  const clientId = body.metadata?.client;
  const method = body.setup_intent?.payment_method;
  if (body.mode !== "setup" || body.status !== "complete" || body.livemode !== link.live || !clientId || !method?.card) return false;
  const db = scopedClient(agencyId);
  const before = await cardRow(db, clientId, link.live);
  if (!before || before.customer_id !== body.customer) return false;
  if (before.payment_method_id === method.id) return true;
  // A page from before, whose card was since changed or removed.
  if (method.customer !== before.customer_id) return false;
  const base = db
    .from("client_cards")
    .update({ payment_method_id: method.id, brand: method.card.brand.slice(0, 40), last4: method.card.last4, exp_month: method.card.exp_month, exp_year: method.card.exp_year, added_at: new Date().toISOString() })
    .eq("client_id", clientId)
    .eq("live", link.live);
  const { data: kept, error } = await (before.payment_method_id ? base.eq("payment_method_id", before.payment_method_id) : base.is("payment_method_id", null)).select("client_id");
  if (error) throw new Error(error.message);
  // The other one of the two got there first.
  if (!kept.length) return (await cardRow(db, clientId, link.live))?.payment_method_id === method.id;
  if (before.payment_method_id) await detach(link, before.payment_method_id).catch(() => null);
  const name = await nameOf(db, clientId);
  const look = { brand: method.card.brand, last4: method.card.last4, exp_month: null, exp_year: null };
  await tellManagers(db, clientId, "payment_card", (fr) => ({
    title: before.payment_method_id ? (fr ? `${name} a changé de carte` : `${name} changed their card`) : fr ? `${name} a mis sa carte` : `${name} added their card`,
    body: cardName(look, fr ? "fr" : "en"),
  }));
  return true;
}

// ---------------------------------------------------------------- it changes, or it goes

const NO_CARD = { payment_method_id: null, brand: null, last4: null, exp_month: null, exp_year: null, added_at: null };

async function detach(link: StripeLink, method: string) {
  const res = await stripe(link.key, `/payment_methods/${method}/detach`, { fields: {} });
  // Already gone there: that is what was wanted.
  if (res.ok || res.status === 404 || res.status === 400) return true;
  logged("detach", res);
  return false;
}

// Removes the card at Stripe, then here. A monthly charge stops with it.
export async function dropCard(agencyId: string, clientId: string): Promise<L | null> {
  const link = await stripeLink(agencyId);
  if (!link) return null;
  const db = scopedClient(agencyId);
  const row = await cardRow(db, clientId, link.live);
  if (!row?.payment_method_id) return null;
  if (!(await detach(link, row.payment_method_id).catch(() => false))) return UNREACHED;
  const { error } = await db
    .from("client_cards")
    .update({ ...NO_CARD, monthly: false, next_on: null })
    .eq("client_id", clientId)
    .eq("live", link.live);
  if (error) return l("Couldn't remove the card. Try again.", "Impossible de retirer la carte. Réessayez.");
  const name = await nameOf(db, clientId);
  await tellManagers(db, clientId, "payment_off", (fr) => ({
    title: fr ? `${name} a retiré sa carte` : `${name} removed their card`,
    body: row.monthly ? (fr ? "Le prélèvement mensuel est arrêté." : "The monthly charge has stopped.") : cardName(row, fr ? "fr" : "en"),
  }));
  return null;
}

// A client about to be deleted here: how to take their card out at Stripe, once they are gone.
export async function cardLeft(agencyId: string, clientId: string): Promise<(() => Promise<unknown>) | null> {
  const link = await stripeLink(agencyId);
  const row = link && (await cardRow(scopedClient(agencyId), clientId, link.live));
  const method = row?.payment_method_id;
  return link && method ? () => detach(link, method).catch(() => null) : null;
}

// Taken out in the Stripe account itself: it can't be charged any more.
export async function cardGone(agencyId: string, live: boolean, method: string) {
  const db = scopedClient(agencyId);
  const { data } = await db.from("client_cards").update({ ...NO_CARD, monthly: false, next_on: null }).eq("payment_method_id", method).eq("live", live).select("client_id");
  for (const { client_id: clientId } of data ?? []) {
    const name = await nameOf(db, clientId);
    await tellManagers(db, clientId, "payment_off", (fr) => ({ title: fr ? `${name} n'a plus de carte` : `${name} has no card any more`, body: fr ? "Elle a été retirée dans Stripe." : "It was removed in Stripe." }));
  }
}

// The bank sent the client a new card, or a new date: Stripe follows it on its own.
export async function cardMoved(agencyId: string, method: Method) {
  if (!method.card) return;
  await scopedClient(agencyId).from("client_cards").update({ last4: method.card.last4, exp_month: method.card.exp_month, exp_year: method.card.exp_year }).eq("payment_method_id", method.id);
}

// A manager asks a client for their card: a notice in the app, and their screens show where.
export async function askForCard(agencyId: string, clientId: string): Promise<L | null> {
  const link = await stripeLink(agencyId);
  const db = scopedClient(agencyId);
  if (!link || !(await nameOf(db, clientId))) return l("Client not found.", "Client introuvable.");
  await db.from("client_cards").upsert({ client_id: clientId, live: link.live }, { onConflict: "agency_id,client_id,live", ignoreDuplicates: true });
  const { error } = await db.from("client_cards").update({ asked_at: new Date().toISOString() }).eq("client_id", clientId).eq("live", link.live);
  if (error) return l("Couldn't ask. Try again.", "Impossible d'envoyer la demande. Réessayez.");
  // Asked after it was passed over in the setup: it is asked there again.
  await db.from("onboardings").update({ card_skipped_at: null }).eq("client_id", clientId);
  await tellPayer(db, clientId, "payment_ask", (fr) => ({ title: fr ? "Ajoutez votre carte" : "Add your card", body: fr ? "Une minute, sur une page sécurisée. Vos factures se paient ensuite toutes seules." : "One minute, on a secure page. Your invoices are then paid for you." }));
  return null;
}

// ---------------------------------------------------------------- the pack, each month

// The pack's price and what the client pays with taxes.
export async function monthlyPrice(db: Db, cents: number) {
  const { data } = await db.from("studio_settings").select("taxes, currency").maybeSingle();
  return { total: totals([{ description: "", detail: "", quantity: 1, unit_cents: cents }], readTaxes(data?.taxes)).total, currency: data?.currency ?? "CAD" };
}

export async function startMonthly(agencyId: string, clientId: string, on: string, cents: number): Promise<L | null> {
  const link = await stripeLink(agencyId);
  if (!link?.live) return l("Monthly charges start once Stripe is linked for real payments.", "Les prélèvements mensuels commencent une fois Stripe relié en mode réel.");
  const db = scopedClient(agencyId);
  const [row, { data: client }] = await Promise.all([cardRow(db, clientId, true), db.from("clients").select("packs(id, price_cents, billing)").eq("id", clientId).maybeSingle()]);
  if (!row?.payment_method_id) return l("This client has no card yet.", "Ce client n'a pas encore de carte.");
  const pack = client?.packs;
  if (!pack || pack.billing !== "monthly" || pack.price_cents <= 0) return l("Give this client a monthly pack first.", "Donnez d'abord un forfait mensuel à ce client.");
  // The amount agreed to is the one that was on the screen.
  if (pack.price_cents !== cents) return l("The pack's price just changed. Check it, then try again.", "Le prix du forfait vient de changer. Vérifiez-le, puis réessayez.");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(on) || Number.isNaN(Date.parse(on)) || on <= studioDay()) return l("Pick a day from tomorrow on.", "Choisissez un jour à partir de demain.");
  const { data: started, error } = await db
    .from("client_cards")
    .update({ monthly: true, monthly_pack_id: pack.id, monthly_cents: pack.price_cents, monthly_day: Number(on.slice(8)), next_on: on })
    .eq("client_id", clientId)
    .eq("live", true)
    .not("payment_method_id", "is", null)
    .select("client_id");
  if (error || !started.length) return l("Couldn't start the monthly charge. Try again.", "Impossible d'activer le prélèvement mensuel. Réessayez.");
  const { total, currency } = await monthlyPrice(db, pack.price_cents);
  await tellPayer(db, clientId, "payment_monthly", (fr) => ({
    title: fr ? "Prélèvement mensuel activé" : "Monthly charge turned on",
    body: fr ? `${formatMoney(total, currency, "fr")} par mois, à partir du ${longDay(on, "fr")}, sur ${cardName(row, "fr")}.` : `${formatMoney(total, currency, "en")} a month, from ${longDay(on, "en")}, on ${cardName(row, "en")}.`,
  }));
  return null;
}

export async function stopMonthly(agencyId: string, clientId: string): Promise<L | null> {
  const { error } = await scopedClient(agencyId).from("client_cards").update({ monthly: false, next_on: null }).eq("client_id", clientId).eq("live", true);
  return error ? l("Couldn't stop the monthly charge. Try again.", "Impossible d'arrêter le prélèvement mensuel. Réessayez.") : null;
}

export function longDay(on: string, lang: Lang) {
  const day = new Intl.DateTimeFormat(lang === "fr" ? "fr-CA" : "en-CA", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${on}T00:00:00Z`));
  return lang === "fr" ? frenchDay(day) : day;
}

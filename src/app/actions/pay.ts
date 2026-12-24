"use server";

import { refresh } from "next/cache";
import { headers } from "next/headers";
import { displayName, requireRole, WELCOME, type Viewer } from "@/lib/auth";
import { getBrand } from "@/lib/brand-server";
import { done, fail, text, type ActionResult } from "@/lib/action-result";
import { getT } from "@/lib/i18n-server";
import type { T } from "@/lib/i18n";
import { siteOrigin } from "@/lib/invites";
import { askForCard, cardPage, clientPay, dropCard, startMonthly, stopMonthly, type Payer } from "@/lib/pay/cards";
import { chargeInvoice, letGo, payPage } from "@/lib/pay/charges";
import { readKey } from "@/lib/pay/shape";
import { connectStripe, disconnectStripe, stripeLink } from "@/lib/pay/stripe";
import { agencyDb } from "@/lib/supabase/agency";

// The clients' cards. A manager links the studio's Stripe account and charges the invoices; a
// client gives their own card, pays, or takes it back.

const UUID = /^[0-9a-f-]{36}$/i;

// ---------------------------------------------------------------- the managers

const BUSY = (t: T) => t("A payment is under way. Try again in a few minutes.", "Un paiement est en cours. Réessayez dans quelques minutes.");

export async function linkStripe(_: ActionResult, formData: FormData): Promise<ActionResult> {
  const viewer = await requireRole("admin");
  const t = await getT();
  const key = text(formData, "key").replace(/\s+/g, "");
  if (!key) return fail(t("Paste the key first.", "Collez d'abord la clé."));
  const read = readKey(key);
  if ("problem" in read) return fail(t(read.problem));
  // From test to real, or back: what is still open is closed with the key it was opened with.
  const old = await stripeLink(viewer.agencyId);
  if (old && old.live !== read.live && !(await letGo(viewer.agencyId))) return fail(BUSY(t));
  const problem = await connectStripe(viewer.agencyId, key, await siteOrigin(), viewer.id);
  if (problem) return fail(t(problem));
  refresh();
  return done();
}

export async function unlinkStripe(): Promise<ActionResult> {
  const viewer = await requireRole("admin");
  const t = await getT();
  if (!(await letGo(viewer.agencyId))) return fail(BUSY(t));
  const gone = await disconnectStripe(viewer.agencyId);
  refresh();
  return gone ? done() : fail(t("Couldn't unlink Stripe. Try again.", "Impossible de délier Stripe. Réessayez."));
}

export async function setCardRequired(on: boolean): Promise<ActionResult> {
  const viewer = await requireRole("admin");
  const t = await getT();
  const { error } = await (await agencyDb()).from("stripe_links").update({ card_required: on === true, updated_by: viewer.id }).eq("agency_id", viewer.agencyId);
  refresh();
  return error ? fail(t("Couldn't save. Try again.", "Impossible d'enregistrer. Réessayez.")) : done();
}

export async function chargeCard(_: ActionResult, formData: FormData): Promise<ActionResult> {
  const viewer = await requireRole("admin");
  const t = await getT();
  const invoiceId = text(formData, "invoiceId");
  if (!UUID.test(invoiceId)) return fail(t("Invoice not found.", "Facture introuvable."));
  const end = await chargeInvoice(viewer.agencyId, invoiceId, viewer.id);
  refresh();
  if ("problem" in end) return fail(t(end.problem));
  if (end.state === "refused") return done(undefined, { refused: "1" });
  if (end.state === "paid") return done(t("Paid.", "Payée."));
  if (end.state === "tried") return done(t("The test worked. No real money moved.", "Le test a fonctionné. Aucun argent réel n'a bougé."));
  return done(t("The bank hasn't answered yet. You'll be told as soon as it does.", "La banque n'a pas encore répondu. Vous serez averti dès que c'est fait."));
}

// The client service and the sellers can ask too: they follow the new clients.
export async function requestCard(_: ActionResult, formData: FormData): Promise<ActionResult> {
  const viewer = await requireRole(...WELCOME);
  const t = await getT();
  const clientId = text(formData, "clientId");
  if (!UUID.test(clientId)) return fail(t("Client not found.", "Client introuvable."));
  const problem = await askForCard(viewer.agencyId, clientId);
  if (problem) return fail(t(problem));
  refresh();
  return done(t("Asked.", "Demandée."));
}

// The studio lets a new client go on without their card.
export async function passCard(formData: FormData) {
  await requireRole(...WELCOME);
  const clientId = text(formData, "clientId");
  if (!UUID.test(clientId)) return;
  await (await agencyDb()).from("onboardings").update({ card_skipped_at: new Date().toISOString() }).eq("client_id", clientId);
  refresh();
}

export async function monthlyOn(_: ActionResult, formData: FormData): Promise<ActionResult> {
  const viewer = await requireRole("admin");
  const t = await getT();
  const clientId = text(formData, "clientId");
  if (!UUID.test(clientId)) return fail(t("Client not found.", "Client introuvable."));
  const problem = await startMonthly(viewer.agencyId, clientId, text(formData, "on"), Number(text(formData, "cents")));
  if (problem) return fail(t(problem));
  refresh();
  return done();
}

export async function monthlyOff(_: ActionResult, formData: FormData): Promise<ActionResult> {
  const viewer = await requireRole("admin");
  const t = await getT();
  const clientId = text(formData, "clientId");
  if (!UUID.test(clientId)) return fail(t("Client not found.", "Client introuvable."));
  const problem = await stopMonthly(viewer.agencyId, clientId);
  if (problem) return fail(t(problem));
  refresh();
  return done();
}

// ---------------------------------------------------------------- the client

async function payer(viewer: Viewer & { clientId: string }, t: T): Promise<Payer> {
  const [h, brand] = await Promise.all([headers(), getBrand()]);
  return { clientId: viewer.clientId, userId: viewer.id, name: displayName(viewer), email: viewer.email, ip: h.get("x-forwarded-for")?.split(",")[0]?.trim() || null, lang: t.lang, studio: brand.studio };
}
async function paying(): Promise<(Viewer & { clientId: string }) | null> {
  const viewer = await requireRole("client");
  return viewer.clientId ? (viewer as Viewer & { clientId: string }) : null;
}
const NO_CLIENT = (t: T) => t("Your space isn't ready yet.", "Votre espace n'est pas encore prêt.");

// Where Stripe sends them back: the step they were at.
async function ways(from: string) {
  const origin = await siteOrigin();
  const to = from === "setup" ? "setup" : "documents";
  return { done: `${origin}/api/pay/back?to=${to}&session_id={CHECKOUT_SESSION_ID}`, cancel: `${origin}${to === "setup" ? "/setup" : "/account/documents"}` };
}

// "Add my card": the address of Stripe's page, which the screen then opens.
export async function giveCard(_: ActionResult, formData: FormData): Promise<ActionResult> {
  const t = await getT();
  const viewer = await paying();
  if (!viewer) return fail(NO_CLIENT(t));
  if (text(formData, "agree") !== "1") return fail(t("Tick the box to go on.", "Cochez la case pour continuer."));
  const page = await cardPage(viewer.agencyId, await payer(viewer, t), await ways(text(formData, "from")));
  return "problem" in page ? fail(t(page.problem)) : done(undefined, { url: page.url });
}

export async function payInvoice(_: ActionResult, formData: FormData): Promise<ActionResult> {
  const t = await getT();
  const viewer = await paying();
  if (!viewer) return fail(NO_CLIENT(t));
  const invoiceId = text(formData, "invoiceId");
  if (!UUID.test(invoiceId)) return fail(t("Invoice not found.", "Facture introuvable."));
  const page = await payPage(viewer.agencyId, await payer(viewer, t), invoiceId, await ways("documents"));
  return "problem" in page ? fail(t(page.problem)) : done(undefined, { url: page.url });
}

export async function takeCardBack(): Promise<ActionResult> {
  const t = await getT();
  const viewer = await paying();
  if (!viewer) return fail(NO_CLIENT(t));
  const problem = await dropCard(viewer.agencyId, viewer.clientId);
  if (problem) return fail(t(problem));
  refresh();
  return done();
}

// "Later", when the studio doesn't insist on it.
export async function cardLater() {
  const viewer = await paying();
  if (!viewer) return;
  const pay = await clientPay(viewer.agencyId, viewer.clientId);
  if (pay?.link.cardRequired) return refresh();
  await (await agencyDb()).from("onboardings").update({ card_skipped_at: new Date().toISOString() }).eq("client_id", viewer.clientId);
  refresh();
}

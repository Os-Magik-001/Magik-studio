"use server";

import { cookies, headers } from "next/headers";
import { refresh, updateTag } from "next/cache";
import { redirect } from "next/navigation";
import { SLUG, domainsTaken, readDomains } from "@/lib/agency-address";
import { copyStarterLibraries } from "@/lib/agency-starter";
import { MAGIK } from "@/lib/brand";
import { getAgency } from "@/lib/brand-server";
import { done, fail, optionalText, text, type ActionResult } from "@/lib/action-result";
import { closeMonths } from "@/lib/franchise/close";
import { addressOf, answers } from "@/lib/franchise/address";
import { loadFranchise, requireFranchise, requireOwner } from "@/lib/franchise/data";
import { moveClient, type Moved } from "@/lib/franchise/move";
import { DEFAULT_SHARE, ofMonth, readShare, sayShare } from "@/lib/franchise/share";
import { LINK_DAYS, isLater, slugOf } from "@/lib/franchise/steps";
import { tellFranchise, tellHouse } from "@/lib/franchise/tell";
import { LANG_COOKIE, isLang, translator, type T } from "@/lib/i18n";
import { getT } from "@/lib/i18n-server";
import { hashToken, newToken } from "@/lib/invites";
import { formatMoney } from "@/lib/onboarding";
import { passwordProblem } from "@/lib/passwords";
import { studioDay } from "@/lib/pay/shape";
import { createPlatformClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import type { Json } from "@/lib/database.types";

// The franchises: made, set up, launched and followed by the first agency's owner; then each
// franchise's own part (its account, its signature, its payments). Their tables belong to no
// agency, so every action asks who is calling before it touches one franchise by its id.

const UUID = /^[0-9a-f-]{36}$/i;
const EMAIL = /^\S+@\S+\.\S+$/;
const DAY = /^20\d\d-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;
const SOUND_SETS = ["studio", "freepd", "mixkit", "incompetech"];
const now = () => new Date().toISOString();
const db = createPlatformClient;
const lost = (t: T) => fail(t("Franchise not found.", "Franchise introuvable."));

// The franchise a form is about, for the owner.
async function theirs(formData: FormData) {
  const viewer = await requireOwner();
  const t = await getT();
  const id = text(formData, "agencyId");
  const { data } = UUID.test(id) ? await db().from("franchises").select("*, agencies!franchises_agency_id_fkey(slug, name, domains, brand, paused_at)").eq("agency_id", id).maybeSingle() : { data: null };
  return { viewer, t, f: data?.agencies ? { ...data, agency: data.agencies } : null };
}

// What a franchise's file holds, as typed. A string: what is wrong with it.
function readFile(formData: FormData, t: T) {
  const contact_name = text(formData, "contactName").slice(0, 120);
  const email = text(formData, "email").toLowerCase().slice(0, 200);
  if (!contact_name) return t("Enter who runs the franchise.", "Entrez qui dirige la franchise.");
  if (!EMAIL.test(email)) return t("Enter their email.", "Entrez son courriel.");
  return { contact_name, email, phone: optionalText(formData, "phone")?.slice(0, 40) ?? null, city: optionalText(formData, "city")?.slice(0, 80) ?? null, language: text(formData, "language") === "en" ? "en" : "fr" };
}

// ---------------------------------------------------------------- making one

// A new franchise with a studio of its own, or a studio already here that becomes one.
export async function createFranchise(_: ActionResult, formData: FormData): Promise<ActionResult> {
  const viewer = await requireOwner();
  const t = await getT();
  const file = readFile(formData, t);
  const share = readShare(text(formData, "share") || String(DEFAULT_SHARE));
  const existing = text(formData, "agencyId");
  const under = text(formData, "under") !== "0";
  if (share === null) return fail(t("The share is a number from 0 to 100.", "La part est un nombre de 0 à 100."));

  let id: string;
  if (existing) {
    const { data: agency } = UUID.test(existing) ? await db().from("agencies").select("id, slug, brand, franchises(status)").eq("id", existing).maybeSingle() : { data: null };
    if (!agency || agency.slug === MAGIK.slug) return fail(t("Choose a studio.", "Choisissez un studio."));
    if (agency.franchises && agency.franchises.status !== "ended") return fail(t("This studio is already a franchise.", "Ce studio est déjà une franchise."));
    if (typeof file === "string") return fail(file);
    // One that comes back keeps its statements and starts again.
    const { error } = await db()
      .from("franchises")
      .upsert({ agency_id: agency.id, ...file, share, status: "setup", starts_on: null, launched_at: null, ended_on: null, created_by: viewer.id }, { onConflict: "agency_id" });
    if (error) return fail(t("Couldn't create the franchise. Try again.", "Impossible de créer la franchise. Réessayez."));
    await db().from("agencies").update({ brand: { ...(agency.brand as object), under } as Json, sound_sets: SOUND_SETS }).eq("id", agency.id);
    id = agency.id;
  } else {
    const name = text(formData, "name").slice(0, 60);
    if (!name) return fail(t("Give the franchise a name.", "Donnez un nom à la franchise."));
    if (typeof file === "string") return fail(file);
    const base = slugOf(name);
    if (!SLUG.test(base)) return fail(t("This name needs a few letters or digits.", "Ce nom doit contenir quelques lettres ou chiffres."));
    const { data: same } = await db().from("agencies").select("slug").like("slug", `${base}%`);
    const taken = new Set((same ?? []).map((a) => a.slug));
    let slug = base;
    for (let n = 2; taken.has(slug); n++) slug = `${base.slice(0, 36)}-${n}`;
    const { data: agency, error } = await db().from("agencies").insert({ name, slug, domains: [], brand: { under }, sound_sets: SOUND_SETS }).select("id").single();
    if (error || !agency) return fail(t("Couldn't create the franchise. Try again.", "Impossible de créer la franchise. Réessayez."));
    const { error: failed } = await db().from("franchises").insert({ agency_id: agency.id, ...file, share, created_by: viewer.id });
    if (failed) {
      await db().from("studio_settings").delete().eq("agency_id", agency.id);
      await db().from("agencies").delete().eq("id", agency.id);
      return fail(t("Couldn't create the franchise. Try again.", "Impossible de créer la franchise. Réessayez."));
    }
    id = agency.id;
  }
  // It starts with the first studio's packs and libraries. Never a reason to fail: it can add
  // its own.
  await Promise.all([copyPacks(id), copyStarterLibraries(id)]).catch((e) => console.error("[franchise] starting content", e));
  updateTag("brand");
  redirect(`/franchises/${id}`);
}

async function copyPacks(agencyId: string) {
  const { data: mine } = await db().from("packs").select("id").eq("agency_id", agencyId).limit(1);
  if (mine?.length) return;
  const { data: first } = await db().from("agencies").select("id, studio_settings(currency)").eq("slug", MAGIK.slug).single();
  if (!first) return;
  const { data: packs } = await db().from("packs").select("name, description, price_cents, billing, videos_per_month, revision_rounds, features, sort").eq("agency_id", first.id).eq("active", true);
  if (packs?.length) await db().from("packs").insert(packs.map((p) => ({ ...p, agency_id: agencyId })));
}

// ---------------------------------------------------------------- its file

export async function saveFranchiseFile(_: ActionResult, formData: FormData): Promise<ActionResult> {
  const { t, f } = await theirs(formData);
  if (!f) return lost(t);
  const name = text(formData, "name").slice(0, 60);
  const file = readFile(formData, t);
  if (!name) return fail(t("Give the franchise a name.", "Donnez un nom à la franchise."));
  if (typeof file === "string") return fail(file);
  const { error } = await db().from("franchises").update({ ...file, notes: optionalText(formData, "notes")?.slice(0, 4000) ?? null }).eq("agency_id", f.agency_id);
  const { error: other } = name === f.agency.name ? { error: null } : await db().from("agencies").update({ name }).eq("id", f.agency_id);
  if (error || other) return fail(t("Couldn't save. Try again.", "Impossible d'enregistrer. Réessayez."));
  updateTag("brand");
  refresh();
  return done(t("Saved.", "Enregistré."));
}

export async function saveFranchiseShare(_: ActionResult, formData: FormData): Promise<ActionResult> {
  const { t, f } = await theirs(formData);
  if (!f) return lost(t);
  const share = readShare(text(formData, "share"));
  const starts = text(formData, "startsOn");
  if (share === null) return fail(t("The share is a number from 0 to 100.", "La part est un nombre de 0 à 100."));
  if (starts && !DAY.test(starts)) return fail(t("Pick a day.", "Choisissez une date."));
  // Once a month is closed, the first day is part of its sums.
  const { count } = await db().from("franchise_statements").select("id", { count: "exact", head: true }).eq("agency_id", f.agency_id);
  if (count && starts && starts !== f.starts_on) return fail(t("The first day can't change once a month is closed.", "Le premier jour ne change plus une fois un mois fermé."));
  const { error } = await db().from("franchises").update({ share, ...(starts ? { starts_on: starts } : {}) }).eq("agency_id", f.agency_id);
  if (error) return fail(t("Couldn't save. Try again.", "Impossible d'enregistrer. Réessayez."));
  if (f.status === "active" && share !== Number(f.share))
    await tellFranchise(f.agency_id, "franchise_share", (fr) => ({
      title: fr ? `La part de Magik passe à ${sayShare(share, "fr")}` : `Magik's share is now ${sayShare(share, "en")}`,
      body: fr ? "Elle s'applique au mois en cours et aux suivants." : "It applies to this month and the next ones.",
    }));
  refresh();
  return done(t("Saved. Months already closed don't change.", "Enregistré. Les mois déjà fermés ne changent pas."));
}

// Under the first studio's name and look, or its own. Its own is kept, and comes back as it was.
export async function saveFranchiseLook(_: ActionResult, formData: FormData): Promise<ActionResult> {
  const { t, f } = await theirs(formData);
  if (!f) return lost(t);
  const { error } = await db().from("agencies").update({ brand: { ...(f.agency.brand as object), under: text(formData, "under") === "1" } as Json }).eq("id", f.agency_id);
  if (error) return fail(t("Couldn't save. Try again.", "Impossible d'enregistrer. Réessayez."));
  updateTag("brand");
  refresh();
  return done(t("Saved. Its people see it at their next page.", "Enregistré. Ses gens le verront à leur prochaine page."));
}

// ---------------------------------------------------------------- the contract

export async function saveFranchiseContract(_: ActionResult, formData: FormData): Promise<ActionResult> {
  const { t, f } = await theirs(formData);
  if (!f) return lost(t);
  const file = formData.get("file");
  const onPaper = text(formData, "onPaper") === "1";
  const signing = onPaper ? { signed_outside: true, signed_at: f.signed_at ?? now() } : {};
  const has = file instanceof File && file.size > 0;
  if (!has && !onPaper) return fail(t("Choose the contract (a PDF).", "Choisissez le contrat (un PDF)."));
  if (!has) {
    await db().from("franchises").update(signing).eq("agency_id", f.agency_id);
    refresh();
    return done(t("Marked as signed on paper.", "Marqué comme signé sur papier."));
  }
  if (file.type !== "application/pdf" && !/\.pdf$/i.test(file.name)) return fail(t("The contract must be a PDF.", "Le contrat doit être un PDF."));
  if (file.size > 4 * 1024 * 1024) return fail(t("This PDF is over 4 MB. Compress it and try again.", "Ce PDF dépasse 4 Mo. Compressez-le et réessayez."));
  const path = `franchises/${f.agency_id}/${crypto.randomUUID()}.pdf`;
  const { error } = await db().storage.from("contracts").upload(path, file, { contentType: "application/pdf", upsert: false });
  if (error) return fail(t("Couldn't upload the contract.", "Impossible de téléverser le contrat."));
  // A new contract is signed again.
  const fresh = { signed_name: null, signed_at: null, signed_by: null, signed_ip: null, signed_outside: false };
  const { error: failed } = await db().from("franchises").update({ contract_path: path, contract_name: file.name.slice(0, 160), ...fresh, ...(onPaper ? { signed_outside: true, signed_at: now() } : {}) }).eq("agency_id", f.agency_id);
  if (failed) {
    await db().storage.from("contracts").remove([path]);
    return fail(t("Couldn't save the contract.", "Impossible d'enregistrer le contrat."));
  }
  if (f.contract_path) await db().storage.from("contracts").remove([f.contract_path]);
  refresh();
  return done(onPaper ? t("Contract added, signed on paper.", "Contrat ajouté, signé sur papier.") : t("Contract added. The franchise signs it in its account.", "Contrat ajouté. La franchise le signera dans son compte."));
}

// ---------------------------------------------------------------- its address

export async function saveFranchiseAddress(_: ActionResult, formData: FormData): Promise<ActionResult> {
  const { t, f } = await theirs(formData);
  if (!f) return lost(t);
  const typed = text(formData, "domain");
  const domains = typed ? readDomains(typed, t) : f.agency.domains;
  if (typeof domains === "string") return fail(domains);
  if (!domains.length) return fail(t("Enter its web address.", "Entrez son adresse web."));
  const taken = await domainsTaken(domains, t, f.agency_id);
  if (taken) return fail(taken);
  if (domains.join() !== f.agency.domains.join()) {
    const { error } = await db().from("agencies").update({ domains }).eq("id", f.agency_id);
    if (error) return fail(t("Couldn't save the address.", "Impossible d'enregistrer l'adresse."));
    updateTag("brand");
  }
  const online = await answers(domains[0], f.agency_id);
  await db().from("franchises").update({ online_at: online ? now() : null }).eq("agency_id", f.agency_id);
  refresh();
  return online ? done() : fail(t(`${domains[0]} is saved but doesn't answer yet. Add it to your hosting, then check again.`, `${domains[0]} est enregistrée, mais ne répond pas encore. Ajoutez-la à votre hébergement, puis vérifiez de nouveau.`));
}

// ---------------------------------------------------------------- the link

export async function makeFranchiseLink(_: ActionResult, formData: FormData): Promise<ActionResult> {
  const { t, f } = await theirs(formData);
  if (!f) return lost(t);
  const domain = f.agency.domains[0];
  if (!domain) return fail(t("Set its web address first: the link opens there.", "Mettez d'abord son adresse web : le lien s'ouvre là."));
  const token = newToken();
  const { error } = await db()
    .from("franchises")
    .update({ link_hash: hashToken(token), link_expires_at: new Date(Date.now() + LINK_DAYS * 86_400_000).toISOString(), link_sent_at: null, link_opened_at: null, link_used_at: null })
    .eq("agency_id", f.agency_id);
  if (error) return fail(t("Couldn't create the link.", "Impossible de créer le lien."));
  refresh();
  return done(undefined, { link: `${await addressOf(domain)}/join/franchise/${token}` });
}

export async function markFranchiseLinkSent(agencyId: string) {
  await requireOwner();
  if (!UUID.test(String(agencyId))) return;
  await db().from("franchises").update({ link_sent_at: now() }).eq("agency_id", agencyId).is("link_sent_at", null).not("link_hash", "is", null);
  refresh();
}

// ---------------------------------------------------------------- launch, pause, end

export async function launchFranchise(_: ActionResult, formData: FormData): Promise<ActionResult> {
  await requireOwner();
  const t = await getT();
  const f = await loadFranchise(text(formData, "agencyId"));
  if (!f || f.status === "ended") return lost(t);
  if (f.status === "active") return done();
  const starts = text(formData, "startsOn") || f.startsOn || studioDay();
  if (!DAY.test(starts)) return fail(t("Pick a day.", "Choisissez une date."));
  if (!f.steps.done.account || !f.steps.done.sign) return fail(t("It needs its account and its signature first.", "Il faut d'abord son compte et sa signature."));
  const { error } = await db().from("franchises").update({ status: "active", starts_on: starts, launched_at: now() }).eq("agency_id", f.id);
  if (error) return fail(t("Couldn't launch it. Try again.", "Impossible de la lancer. Réessayez."));
  updateTag("brand");
  await tellFranchise(f.id, "franchise_launched", (fr) => ({ title: fr ? "Votre franchise est lancée" : "Your franchise is launched", body: fr ? "Tout est ouvert. Bienvenue chez Magik." : "Everything is open. Welcome to Magik." }));
  // Its first day may be in the past: those months are closed right away.
  await closeMonths(f.id).catch((e) => console.error("[franchise] first months", e));
  refresh();
  return done(t(`${f.name} is launched.`, `${f.name} est lancée.`));
}

export async function pauseFranchise(_: ActionResult, formData: FormData): Promise<ActionResult> {
  const { t, f } = await theirs(formData);
  if (!f) return lost(t);
  const paused = text(formData, "pause") === "1";
  const { error } = await db().from("agencies").update({ paused_at: paused ? now() : null }).eq("id", f.agency_id);
  if (error) return fail(t("Couldn't save. Try again.", "Impossible d'enregistrer. Réessayez."));
  updateTag("brand");
  refresh();
  return done(paused ? t("Its access is paused. Nobody gets in, clients included.", "Son accès est suspendu. Personne n'entre, ses clients non plus.") : t("Its access is back.", "Son accès est rétabli."));
}

// It stops being a franchise: it keeps its studio and its clients under its own name, and one last
// statement comes at the end of the month.
export async function endFranchise(_: ActionResult, formData: FormData): Promise<ActionResult> {
  const { viewer, t, f } = await theirs(formData);
  if (!f) return lost(t);
  if (text(formData, "confirm").toLowerCase() !== f.agency.name.toLowerCase()) return fail(t("That isn't its name. Type it as shown.", "Ce n'est pas son nom. Tapez-le comme affiché."));
  // Clients handed over are taken back first: they would leave with it.
  const { data: given } = await db().from("clients").select("name").eq("agency_id", f.agency_id).eq("from_agency_id", viewer.agencyId).order("name").limit(100);
  if (given?.length) {
    const names = given.slice(0, 4).map((c) => c.name).join(", ") + (given.length > 4 ? "…" : "");
    return fail(t(`Take your clients back first: ${names}.`, `Reprenez d'abord vos clients : ${names}.`));
  }
  const { error } = await db().from("franchises").update({ status: "ended", ended_on: studioDay() }).eq("agency_id", f.agency_id);
  if (error) return fail(t("Couldn't save. Try again.", "Impossible d'enregistrer. Réessayez."));
  await db().from("agencies").update({ brand: { ...(f.agency.brand as object), under: false } as Json }).eq("id", f.agency_id);
  updateTag("brand");
  refresh();
  return done();
}

// Ended by mistake: it goes on as before, the same month. Later, it is made a franchise again with a
// new first day, so nothing it was paid in between is counted.
export async function reopenFranchise(_: ActionResult, formData: FormData): Promise<ActionResult> {
  const { t, f } = await theirs(formData);
  if (!f) return lost(t);
  const { data, error } = await db().from("franchises").update({ status: "active", ended_on: null }).eq("agency_id", f.agency_id).eq("status", "ended").gte("ended_on", `${studioDay().slice(0, 7)}-01`).select("agency_id");
  if (error || !data.length) return fail(t("Couldn't reopen it. Create it again from Franchises.", "Impossible de la rouvrir. Créez-la de nouveau dans Franchises."));
  updateTag("brand");
  refresh();
  return done();
}

// ---------------------------------------------------------------- handing over clients

const WHY: Record<Exclude<Moved, "ok">, (t: T, name: string) => string> = {
  busy: (t, name) => t(`${name}: something is being made for them, or a payment is under way.`, `${name} : une création ou un paiement est en cours.`),
  gone: (t, name) => t(`${name}: already gone.`, `${name} : introuvable.`),
  failed: (t, name) => t(`${name}: couldn't be moved.`, `${name} : le transfert a échoué.`),
};

export async function giveClients(_: ActionResult, formData: FormData): Promise<ActionResult> {
  const { viewer, t, f } = await theirs(formData);
  if (!f || f.status === "ended") return lost(t);
  const ids = [...new Set(formData.getAll("clients").map(String).filter((id) => UUID.test(id)))].slice(0, 50);
  if (!ids.length) return fail(t("Pick at least one client.", "Choisissez au moins un client."));
  const domain = f.agency.domains[0];
  if (!domain) return fail(t("Set its web address first: its clients sign in there.", "Mettez d'abord son adresse web : ses clients s'y connectent."));
  // Only the owner's own clients.
  const { data: clients } = await db().from("clients").select("id, name").eq("agency_id", viewer.agencyId).in("id", ids);
  const moved: { id: string; name: string }[] = [];
  const problems: string[] = [];
  for (const c of clients ?? []) {
    const result = await moveClient(c.id, f.agency_id);
    if (result === "ok") {
      moved.push(c);
      await tellFranchise(f.agency_id, "franchise_client", (fr) => ({ title: fr ? `Magik vous confie ${c.name}` : `Magik gives you ${c.name}`, body: fr ? "Ses vidéos, sa marque et ses accès sont chez vous." : "Their videos, brand and sign-ins are with you." }), c.id);
    } else problems.push(WHY[result](t, c.name));
  }
  refresh();
  if (!moved.length) return fail(problems.join(" ") || t("Client not found.", "Client introuvable."));
  return done(problems.join(" ") || undefined, { gone: moved.map((c) => c.id).join(","), names: moved.map((c) => c.name).join(", "), address: await addressOf(domain) });
}

// Back to the first studio: only the clients it gave.
export async function takeClientBack(_: ActionResult, formData: FormData): Promise<ActionResult> {
  const viewer = await requireOwner();
  const t = await getT();
  const id = text(formData, "clientId");
  const { data: client } = UUID.test(id) ? await db().from("clients").select("id, name, agency_id, from_agency_id").eq("id", id).maybeSingle() : { data: null };
  if (!client || client.from_agency_id !== viewer.agencyId) return fail(t("Client not found.", "Client introuvable."));
  const result = await moveClient(client.id, viewer.agencyId);
  if (result !== "ok") return fail(WHY[result](t, client.name));
  await tellFranchise(client.agency_id, "franchise_taken", (fr) => ({ title: fr ? `Magik reprend ${client.name}` : `Magik takes ${client.name} back`, body: fr ? "Vos factures pour ce client restent chez vous." : "Your invoices for this client stay with you." }));
  refresh();
  return done(t(`${client.name} is back with you.`, `${client.name} est de retour chez vous.`), { gone: client.id });
}

// ---------------------------------------------------------------- the statements

export async function receiveStatement(formData: FormData) {
  await requireOwner();
  const id = text(formData, "statementId");
  if (!UUID.test(id)) return;
  const undo = text(formData, "undo") === "1";
  const change = db().from("franchise_statements").update({ paid_at: undo ? null : now() }).eq("id", id);
  const { data } = await (undo ? change.not("paid_at", "is", null) : change.is("paid_at", null)).select("agency_id, month, total_cents, currency").maybeSingle();
  if (data && !undo)
    await tellFranchise(data.agency_id, "franchise_received", (fr) => ({
      title: fr ? "Magik a reçu votre paiement" : "Magik received your payment",
      body: fr ? `Relevé ${ofMonth(data.month, "fr")} : ${formatMoney(Number(data.total_cents), data.currency, "fr")}.` : `Statement ${ofMonth(data.month, "en")}: ${formatMoney(Number(data.total_cents), data.currency, "en")}.`,
    }));
  refresh();
}

// The franchise says it paid.
export async function sayStatementPaid(formData: FormData) {
  const { agency } = await requireFranchise();
  const id = text(formData, "statementId");
  if (!UUID.test(id)) return;
  const undo = text(formData, "undo") === "1";
  const change = db().from("franchise_statements").update({ sent_at: undo ? null : now() }).eq("id", id).eq("agency_id", agency.id).is("paid_at", null);
  const { data } = await (undo ? change.not("sent_at", "is", null) : change.is("sent_at", null)).select("month, total_cents, currency").maybeSingle();
  if (data && !undo)
    await tellHouse("franchises_sent", (fr) => ({
      title: fr ? `${agency.name} : paiement envoyé` : `${agency.name}: payment sent`,
      body: fr ? `Relevé ${ofMonth(data.month, "fr")} : ${formatMoney(Number(data.total_cents), data.currency, "fr")}.` : `Statement ${ofMonth(data.month, "en")}: ${formatMoney(Number(data.total_cents), data.currency, "en")}.`,
    }));
  refresh();
}

// ---------------------------------------------------------------- the franchise's own steps

// The franchise a link is for, at its own address only.
async function byToken(token: string) {
  if (!/^[A-Za-z0-9_-]{20,64}$/.test(token)) return null;
  const agency = await getAgency();
  const { data } = await db().from("franchises").select("agency_id, link_expires_at, link_opened_at, link_used_at").eq("link_hash", hashToken(token)).eq("agency_id", agency.id).maybeSingle();
  return data ? { ...data, agency } : null;
}

export async function markFranchiseLinkOpened(token: string) {
  const link = await byToken(String(token ?? ""));
  if (!link || link.link_opened_at || link.link_used_at) return;
  await db().from("franchises").update({ link_opened_at: now() }).eq("agency_id", link.agency_id).is("link_opened_at", null);
}

export async function openFranchiseAccount(_: ActionResult, formData: FormData): Promise<ActionResult> {
  const shown = text(formData, "lang");
  const t = isLang(shown) ? translator(shown) : await getT();
  const link = await byToken(text(formData, "token"));
  const used = t("This link has already been used to open an account. Sign in instead.", "Ce lien a déjà servi à ouvrir un compte. Connectez-vous plutôt.");
  if (!link) return fail(t("This link isn't valid. Ask Magik for a new one.", "Ce lien n'est pas valide. Demandez-en un nouveau à Magik."));
  if (link.link_used_at) return fail(used);
  if (Date.parse(link.link_expires_at!) <= Date.now()) return fail(t("This link has expired. Ask Magik for a new one.", "Ce lien a expiré. Demandez-en un nouveau à Magik."));
  const fullName = text(formData, "fullName").slice(0, 120);
  const email = text(formData, "email").toLowerCase();
  const password = formData.get("password");
  if (!fullName) return fail(t("Enter your name.", "Entrez votre nom."));
  if (!EMAIL.test(email)) return fail(t("Enter a valid email address.", "Entrez une adresse courriel valide."));
  const weak = passwordProblem(password, t.lang);
  if (weak) return fail(weak);
  if (password !== formData.get("confirm")) return fail(t("The two passwords don't match.", "Les deux mots de passe ne correspondent pas."));

  // The link is taken first, so it can't open two accounts.
  const { data: claimed } = await db().from("franchises").update({ link_used_at: now() }).eq("agency_id", link.agency_id).is("link_used_at", null).select("agency_id").maybeSingle();
  if (!claimed) return fail(used);
  const release = () => db().from("franchises").update({ link_used_at: null }).eq("agency_id", link.agency_id);
  const { data: created, error } = await db().auth.admin.createUser({ email, password: password as string, email_confirm: true, user_metadata: { full_name: fullName } });
  if (error || !created.user) {
    await release();
    return fail(
      error?.code === "email_exists"
        ? t("This email already has an account. Sign in with it, or use another email.", "Ce courriel a déjà un compte. Connectez-vous avec lui, ou utilisez un autre courriel.")
        : error?.code === "weak_password"
          ? t("That password is too weak. Pick a longer one.", "Ce mot de passe est trop faible. Choisissez-en un plus long.")
          : t("Couldn't open your account. Try again.", "Impossible d'ouvrir votre compte. Réessayez."),
    );
  }
  const { error: profileError } = await db().from("profiles").insert({ id: created.user.id, email, full_name: fullName, role: "admin", agency_id: link.agency_id, preferences: { lang: t.lang } });
  if (profileError) {
    await db().auth.admin.deleteUser(created.user.id);
    await release();
    return fail(t("Couldn't open your account. Try again.", "Impossible d'ouvrir votre compte. Réessayez."));
  }
  const supabase = await createClient();
  await supabase.auth.signInWithPassword({ email, password: password as string });
  const jar = await cookies();
  if (!isLang(jar.get(LANG_COOKIE)?.value)) jar.set(LANG_COOKIE, t.lang, { path: "/", maxAge: 60 * 60 * 24 * 400, sameSite: "lax" });
  await tellHouse("franchises_account", (fr) => ({ title: fr ? `${link.agency.name} : compte ouvert` : `${link.agency.name}: account opened`, body: fr ? `${fullName} (${email}) continue l'installation.` : `${fullName} (${email}) goes on with the setup.` }));
  redirect("/franchise");
}

export async function signFranchiseContract(_: ActionResult, formData: FormData): Promise<ActionResult> {
  const { viewer, agency } = await requireFranchise();
  const t = await getT();
  const signature = text(formData, "signature").slice(0, 120);
  if (text(formData, "agree") !== "1") return fail(t("Tick the box to confirm you've read and accept the contract.", "Cochez la case pour confirmer que vous avez lu et accepté le contrat."));
  if (signature.length < 3) return fail(t("Type your full name to sign.", "Tapez votre nom complet pour signer."));
  const ip = ((await headers()).get("x-forwarded-for") ?? "").split(",")[0].trim().slice(0, 60) || null;
  // Exactly the file they were shown: a contract replaced meanwhile isn't signed by mistake.
  const { data: signed } = await db()
    .from("franchises")
    .update({ signed_name: signature, signed_at: now(), signed_by: viewer.id, signed_ip: ip, signed_outside: false })
    .eq("agency_id", agency.id)
    .eq("contract_path", text(formData, "contract"))
    .is("signed_at", null)
    .select("agency_id")
    .maybeSingle();
  if (!signed) {
    refresh();
    return fail(t("The contract has changed. Read it again.", "Le contrat a changé. Relisez-le."));
  }
  await tellHouse("franchises_signed", (fr) => ({ title: fr ? `${agency.name} : contrat signé` : `${agency.name}: contract signed`, body: fr ? `Signé dans l'app par ${signature}.` : `Signed in the app by ${signature}.` }));
  await tellIfReady(agency.id);
  refresh();
  return done(t("Signed. Thank you.", "Signé. Merci."));
}

export async function putOffFranchiseStep(formData: FormData) {
  const { agency } = await requireFranchise();
  const step = text(formData, "step");
  if (!isLater(step)) return;
  const at = text(formData, "undo") === "1" ? null : now();
  await db()
    .from("franchises")
    .update(step === "payments" ? { payments_skipped_at: at } : { team_skipped_at: at })
    .eq("agency_id", agency.id);
  if (at) await tellIfReady(agency.id);
  refresh();
}

// The franchise finished its part: it says so, and the owner launches it.
export async function askLaunch(): Promise<ActionResult> {
  const { agency } = await requireFranchise();
  const t = await getT();
  await tellIfReady(agency.id);
  return done(t("Magik knows.", "Magik est au courant."));
}

async function tellIfReady(id: string) {
  const f = await loadFranchise(id);
  if (!f || f.status !== "setup" || !f.steps.ready) return;
  // Said once: an unread one is enough.
  const { data } = await db().from("notifications").select("id").eq("kind", "franchises_ready").like("title", `%${f.name.replace(/[%_\\]/g, "\\$&")}%`).is("read_at", null).limit(1);
  if (data?.length) return;
  await tellHouse("franchises_ready", (fr) => ({ title: fr ? `${f.name} est prête à être lancée` : `${f.name} is ready to launch`, body: fr ? "Toutes les étapes sont faites." : "Every step is done." }));
}

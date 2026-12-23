"use server";

import { refresh } from "next/cache";
import { after } from "next/server";
import { redirect } from "next/navigation";
import { requireRole } from "@/lib/auth";
import { claudeConfigured } from "@/lib/claude";
import { writeInvoiceWording } from "@/lib/agents";
import { agencyDb } from "@/lib/supabase/agency";
import { done, fail, optionalText, text, type ActionResult } from "@/lib/action-result";
import { DEFAULT_LINK_DAYS, LINK_DAYS, isSkippable } from "@/lib/onboarding";
import { defaultNote, packLine, readTaxes, totals, type Lang } from "@/lib/invoices";
import { hashToken, newToken, siteOrigin } from "@/lib/invites";
import { getBrand } from "@/lib/brand-server";
import { getAgency } from "@/lib/brand-server";
import { getT } from "@/lib/i18n-server";
import type { T } from "@/lib/i18n";
import { askPicture, fetchClientPicture } from "@/lib/client-pictures";
import { instagramHandle } from "@/lib/inspiration/links";

// The seller's lane of onboarding: client details -> pack -> invoice -> contract -> link.
// Sellers and studio managers only. Writes go through the secret key after the role check.

const EMAIL = /^\S+@\S+\.\S+$/;
const UUID = /^[0-9a-f-]{36}$/i;
const now = () => new Date().toISOString();
// Dates on invoices are the studio's (Montréal), not the server's (UTC).
const localDate = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Toronto" }).format(d);
const safeName = (name: string) => name.normalize("NFKD").replace(/[^\w.-]+/g, "_").slice(-100);

function clientFields(formData: FormData) {
  return {
    name: text(formData, "name").slice(0, 120),
    contact_name: optionalText(formData, "contactName"),
    email: optionalText(formData, "email")?.toLowerCase() ?? null,
    phone: optionalText(formData, "phone"),
    address: optionalText(formData, "address"),
    website: optionalText(formData, "website"),
    instagram: instagramHandle(text(formData, "instagram")) ?? optionalText(formData, "instagram")?.replace(/^@+/, "").slice(0, 120) ?? null,
    language: text(formData, "language") === "en" ? "en" : "fr",
    notes: optionalText(formData, "notes"),
  };
}

function clientProblem(f: ReturnType<typeof clientFields>, t: T) {
  if (!f.name) return t("Give the client's business a name.", "Donnez un nom à l'entreprise du client.");
  if (!f.contact_name) return t("Add the name of the person you deal with.", "Ajoutez le nom de votre personne-ressource.");
  if (!f.email || !EMAIL.test(f.email)) return t("Enter the client's email address: the link goes there.", "Entrez le courriel du client : le lien y sera envoyé.");
  return null;
}

// Their Instagram gives the client their picture, fetched once the page has answered.
async function pictureFrom(agencyId: string, clientId: string, instagram: string | null) {
  const handle = instagramHandle(instagram ?? "");
  if (await askPicture(await agencyDb(), clientId, handle)) after(() => fetchClientPicture(agencyId, clientId, handle!));
}

// ---------------------------------------------------------------- 1. client infos

export async function createOnboardingClient(_: ActionResult, formData: FormData): Promise<ActionResult> {
  const viewer = await requireRole("admin", "seller");
  const t = await getT();
  const f = clientFields(formData);
  const problem = clientProblem(f, t);
  if (problem) return fail(problem);
  const admin = await agencyDb();
  const { data, error } = await admin.from("clients").insert({ ...f, seller_id: viewer.id }).select("id").single();
  if (error) return fail(t("Couldn't create the client.", "Impossible de créer le client."));
  await Promise.all([admin.from("brand_kits").insert({ client_id: data.id }), admin.from("onboardings").insert({ client_id: data.id })]);
  // Started from a lead in the Sales app: the lead becomes this client.
  const leadId = text(formData, "leadId");
  if (UUID.test(leadId)) await admin.from("leads").update({ client_id: data.id, status: "won" }).eq("id", leadId).is("client_id", null);
  await pictureFrom(viewer.agencyId, data.id, f.instagram);
  redirect(`/onboarding/${data.id}?step=pack`);
}

// An existing client (from before onboarding) goes through it too.
export async function startOnboarding(formData: FormData) {
  await requireRole("admin", "seller");
  const clientId = text(formData, "clientId");
  if (!UUID.test(clientId)) return;
  await (await agencyDb()).from("onboardings").upsert({ client_id: clientId }, { onConflict: "client_id", ignoreDuplicates: true });
  redirect(`/onboarding/${clientId}`);
}

export async function saveClientInfos(_: ActionResult, formData: FormData): Promise<ActionResult> {
  const viewer = await requireRole("admin", "seller");
  const t = await getT();
  const clientId = text(formData, "clientId");
  if (!UUID.test(clientId)) return fail(t("Client not found.", "Client introuvable."));
  const f = clientFields(formData);
  const problem = clientProblem(f, t);
  if (problem) return fail(problem);
  const { error } = await (await agencyDb()).from("clients").update(f).eq("id", clientId);
  if (error) return fail(t("Couldn't save the details.", "Impossible d'enregistrer les coordonnées."));
  await pictureFrom(viewer.agencyId, clientId, f.instagram);
  refresh();
  return done(t("Saved.", "Enregistré."));
}

// ---------------------------------------------------------------- 2. pack

export async function choosePack(_: ActionResult, formData: FormData): Promise<ActionResult> {
  await requireRole("admin", "seller");
  const t = await getT();
  const clientId = text(formData, "clientId");
  const packId = text(formData, "packId");
  const pick = t("Pick one of the packs.", "Choisissez l'un des forfaits.");
  if (!UUID.test(clientId) || !UUID.test(packId)) return fail(pick);
  const admin = await agencyDb();
  const { data: pack } = await admin.from("packs").select("id, revision_rounds, active").eq("id", packId).maybeSingle();
  if (!pack?.active) return fail(pick);
  // The pack's revision rounds become the client's limit (beyond it, changes are billable).
  const { error } = await admin.from("clients").update({ pack_id: pack.id, revision_limit: pack.revision_rounds }).eq("id", clientId);
  if (error) return fail(t("Couldn't save the pack.", "Impossible d'enregistrer le forfait."));
  redirect(`/onboarding/${clientId}?step=invoice`);
}

function packFields(formData: FormData) {
  const price = Number(text(formData, "price").replace(/\s/g, "").replace(",", "."));
  const videos = text(formData, "videosPerMonth");
  return {
    name: text(formData, "name").slice(0, 80),
    description: optionalText(formData, "description")?.slice(0, 400) ?? null,
    price_cents: Number.isFinite(price) ? Math.round(price * 100) : NaN,
    billing: text(formData, "billing") === "one_time" ? "one_time" : "monthly",
    videos_per_month: videos ? Number(videos) : null,
    revision_rounds: Number(text(formData, "revisionRounds") || "2"),
    features: text(formData, "features")
      .split("\n")
      .map((x) => x.trim())
      .filter(Boolean)
      .slice(0, 12),
  };
}

export async function savePack(_: ActionResult, formData: FormData): Promise<ActionResult> {
  await requireRole("admin");
  const t = await getT();
  const id = optionalText(formData, "packId");
  const f = packFields(formData);
  if (!f.name) return fail(t("Give the pack a name.", "Donnez un nom au forfait."));
  if (!Number.isFinite(f.price_cents) || f.price_cents < 0) return fail(t("Enter the price, e.g. 1500 or 1499.99.", "Entrez le prix, p. ex. 1500 ou 1499,99."));
  if (f.videos_per_month !== null && (!Number.isInteger(f.videos_per_month) || f.videos_per_month < 0 || f.videos_per_month > 200)) {
    return fail(t("Videos per month must be a whole number.", "Le nombre de vidéos par mois doit être un nombre entier."));
  }
  if (!Number.isInteger(f.revision_rounds) || f.revision_rounds < 0 || f.revision_rounds > 20) return fail(t("Revision rounds must be from 0 to 20.", "Les rondes de modifications vont de 0 à 20."));
  const admin = await agencyDb();
  const { error } = id ? await admin.from("packs").update(f).eq("id", id) : await admin.from("packs").insert({ ...f, active: true });
  if (error) return fail(t("Couldn't save the pack.", "Impossible d'enregistrer le forfait."));
  refresh();
  return done(id ? t("Pack saved.", "Forfait enregistré.") : t("Pack added.", "Forfait ajouté."));
}

export async function setPackActive(formData: FormData) {
  await requireRole("admin");
  const id = text(formData, "packId");
  if (!UUID.test(id)) return;
  await (await agencyDb()).from("packs").update({ active: text(formData, "active") === "1" }).eq("id", id);
  refresh();
}

// ---------------------------------------------------------------- 3. invoice

export async function generateInvoice(_: ActionResult, formData: FormData): Promise<ActionResult> {
  const viewer = await requireRole("admin", "seller");
  const tr = await getT();
  const clientId = text(formData, "clientId");
  if (!UUID.test(clientId)) return fail(tr("Client not found.", "Client introuvable."));
  const admin = await agencyDb();
  const [{ data: client }, { data: settings }] = await Promise.all([
    admin
      .from("clients")
      .select("id, name, contact_name, email, phone, address, language, packs(id, name, description, price_cents, billing, videos_per_month, revision_rounds, features)")
      .eq("id", clientId)
      .maybeSingle(),
    admin.from("studio_settings").select("*").maybeSingle(),
  ]);
  if (!client) return fail(tr("Client not found.", "Client introuvable."));
  const pack = client.packs;
  if (!pack) return fail(tr("Choose the pack first: the invoice bills it.", "Choisissez d'abord le forfait : la facture le reprend."));
  if (!settings) return fail(tr("The studio's invoice details are missing.", "Les détails de facturation du studio sont manquants."));
  const lang: Lang = client.language === "en" ? "en" : "fr";

  // Claude words the line and the note in the client's language; the numbers are ours.
  let wording: { detail: string; note: string } | null = null;
  if (claudeConfigured()) {
    try {
      wording = await writeInvoiceWording({ clientName: client.name, language: lang, pack, paymentTerms: settings.payment_terms_days });
    } catch {
      wording = null;
    }
  }
  const lines = [packLine(pack, lang, wording?.detail)];
  const taxes = readTaxes(settings.taxes);
  const t = totals(lines, taxes);

  const { data: number, error: numberError } = await admin.rpc("take_invoice_number", { agency: (await getAgency()).id });
  if (numberError || !number) return fail(tr("Couldn't number the invoice.", "Impossible de numéroter la facture."));
  // An unpaid invoice from before is replaced, not deleted.
  await admin.from("invoices").update({ status: "void" }).eq("client_id", client.id).in("status", ["issued", "sent"]);

  const issued = new Date();
  const { error } = await admin.from("invoices").insert({
    client_id: client.id,
    number,
    pack_id: pack.id,
    status: "issued",
    issued_on: localDate(issued),
    due_on: localDate(new Date(issued.getTime() + settings.payment_terms_days * 86_400_000)),
    currency: settings.currency,
    lines,
    taxes: t.taxLines,
    subtotal_cents: t.subtotal,
    total_cents: t.total,
    notes: wording?.note?.trim() || defaultNote(lang, settings.payment_terms_days),
    language: lang,
    bill_to: { name: client.name, contact: client.contact_name, email: client.email, phone: client.phone, address: client.address },
    issuer: {
      name: settings.business_name,
      email: settings.email,
      phone: settings.phone,
      address: settings.address,
      website: settings.website,
      taxes,
      payment_instructions: settings.payment_instructions,
    },
    written_by_claude: !!wording,
    created_by: viewer.id,
  });
  if (error) return fail(tr("Couldn't save the invoice.", "Impossible d'enregistrer la facture."));
  refresh();
  return done(tr(`Invoice ${number} is ready.`, `La facture ${number} est prête.`));
}

export async function setInvoiceStatus(formData: FormData) {
  await requireRole("admin", "seller");
  const id = text(formData, "invoiceId");
  const status = text(formData, "status");
  if (!UUID.test(id) || !["issued", "sent", "paid", "void"].includes(status)) return;
  await (await agencyDb())
    .from("invoices")
    .update({
      status,
      ...(status === "paid" ? { paid_at: now() } : {}),
      ...(status === "sent" ? { sent_at: now() } : {}),
    })
    .eq("id", id);
  refresh();
}

export async function saveStudioSettings(_: ActionResult, formData: FormData): Promise<ActionResult> {
  await requireRole("admin");
  const t = await getT();
  const terms = Number(text(formData, "paymentTerms"));
  if (!Number.isInteger(terms) || terms < 0 || terms > 120) return fail(t("Payment terms are a number of days, 0 to 120.", "Le délai de paiement est un nombre de jours, de 0 à 120."));
  const prefix = text(formData, "invoicePrefix").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 8);
  if (!prefix) return fail(t("Give invoice numbers a prefix, like MGK.", "Donnez un préfixe aux numéros de facture, comme MGK."));
  const taxes = [0, 1, 2]
    .map((i) => ({
      name: text(formData, `taxName${i}`).slice(0, 20),
      rate: Number(text(formData, `taxRate${i}`).replace(",", ".")),
      number: text(formData, `taxNumber${i}`).slice(0, 40),
    }))
    .filter((tax) => tax.name);
  if (taxes.some((tax) => !Number.isFinite(tax.rate) || tax.rate < 0 || tax.rate > 50)) return fail(t("Tax rates are percentages, like 5 or 9.975.", "Les taux de taxe sont des pourcentages, comme 5 ou 9,975."));
  const currency = text(formData, "currency").toUpperCase();
  const { error } = await (await agencyDb())
    .from("studio_settings")
    .update({
      business_name: text(formData, "businessName") || (await getBrand()).studio,
      address: optionalText(formData, "address"),
      email: optionalText(formData, "email"),
      phone: optionalText(formData, "phone"),
      website: optionalText(formData, "website"),
      currency: ["CAD", "USD", "EUR"].includes(currency) ? currency : "CAD",
      taxes,
      payment_terms_days: terms,
      payment_instructions: optionalText(formData, "paymentInstructions"),
      invoice_prefix: prefix,
    });
  if (error) return fail(t("Couldn't save the invoice details.", "Impossible d'enregistrer les détails de facturation."));
  refresh();
  return done(t("Saved. New invoices use these details.", "Enregistré. Les nouvelles factures utilisent ces détails."));
}

// ---------------------------------------------------------------- 4. contract

export async function uploadContract(_: ActionResult, formData: FormData): Promise<ActionResult> {
  const viewer = await requireRole("admin", "seller");
  const t = await getT();
  const clientId = text(formData, "clientId");
  const file = formData.get("file");
  if (!UUID.test(clientId)) return fail(t("Client not found.", "Client introuvable."));
  if (!(file instanceof File) || !file.size) return fail(t("Choose the contract (a PDF).", "Choisissez le contrat (un PDF)."));
  if (file.type !== "application/pdf" && !/\.pdf$/i.test(file.name)) return fail(t("The contract must be a PDF.", "Le contrat doit être un PDF."));
  if (file.size > 4 * 1024 * 1024) return fail(t("This PDF is over 4 MB. Compress it and try again.", "Ce PDF dépasse 4 Mo. Compressez-le et réessayez."));
  const admin = await agencyDb();
  const { data: client } = await admin.from("clients").select("id").eq("id", clientId).maybeSingle();
  if (!client) return fail(t("Client not found.", "Client introuvable."));
  const path = `${client.id}/${crypto.randomUUID()}-${safeName(file.name)}`;
  const { error: uploadError } = await admin.storage.from("contracts").upload(path, file, { contentType: "application/pdf", upsert: false });
  if (uploadError) return fail(t("Couldn't upload the contract.", "Impossible de téléverser le contrat."));
  // Signed on paper, or before the link: the client won't be asked to sign in the app.
  const signedOutside = text(formData, "signedOutside") === "1";
  const { error } = await admin.from("contracts").insert({
    client_id: client.id,
    storage_path: path,
    file_name: file.name.slice(0, 160),
    created_by: viewer.id,
    ...(signedOutside ? { status: "signed", signed_outside: true, signed_at: now() } : {}),
  });
  if (error) {
    await admin.storage.from("contracts").remove([path]);
    return fail(t("Couldn't save the contract.", "Impossible d'enregistrer le contrat."));
  }
  refresh();
  return done(
    signedOutside
      ? t("Contract added, marked as signed.", "Contrat ajouté, marqué comme signé.")
      : t("Contract added. The client signs it after opening their account.", "Contrat ajouté. Le client le signera après avoir ouvert son compte."),
  );
}

export async function markContractSigned(formData: FormData) {
  await requireRole("admin", "seller");
  const id = text(formData, "contractId");
  if (!UUID.test(id)) return;
  await (await agencyDb()).from("contracts").update({ status: "signed", signed_outside: true, signed_at: now() }).eq("id", id).eq("status", "awaiting_signature");
  refresh();
}

export async function removeContract(formData: FormData) {
  await requireRole("admin", "seller");
  const id = text(formData, "contractId");
  if (!UUID.test(id)) return;
  const admin = await agencyDb();
  const { data } = await admin.from("contracts").select("storage_path").eq("id", id).maybeSingle();
  if (!data) return;
  await admin.from("contracts").delete().eq("id", id);
  await admin.storage.from("contracts").remove([data.storage_path]);
  refresh();
}

// ---------------------------------------------------------------- skipping 3 and 4

// The invoice or the contract isn't needed for this client: the file moves on to the next
// step. "undo" brings the step back. Making the invoice or adding the contract later still works.
export async function skipOnboardingStep(formData: FormData) {
  await requireRole("admin", "seller");
  const clientId = text(formData, "clientId");
  const step = text(formData, "step");
  if (!UUID.test(clientId) || !isSkippable(step)) return;
  const undo = text(formData, "undo") === "1";
  const at = undo ? null : now();
  const db = await agencyDb();
  const { error } = await (step === "invoice"
    ? db.from("onboardings").update({ invoice_skipped_at: at }).eq("client_id", clientId)
    : db.from("onboardings").update({ contract_skipped_at: at }).eq("client_id", clientId));
  // Not saved: the page stays on the step, which still shows as to do.
  if (error || undo) return refresh();
  redirect(`/onboarding/${clientId}?step=${step === "invoice" ? "contract" : "link"}`);
}

// ---------------------------------------------------------------- 5. the link

export async function createInviteLink(_: ActionResult, formData: FormData): Promise<ActionResult> {
  const viewer = await requireRole("admin", "seller");
  const t = await getT();
  const clientId = text(formData, "clientId");
  const days = Number(text(formData, "days"));
  const valid = (LINK_DAYS as readonly number[]).includes(days) ? days : DEFAULT_LINK_DAYS;
  if (!UUID.test(clientId)) return fail(t("Client not found.", "Client introuvable."));
  const admin = await agencyDb();
  const { data: client } = await admin.from("clients").select("id, email").eq("id", clientId).maybeSingle();
  if (!client) return fail(t("Client not found.", "Client introuvable."));
  // A new link replaces any link still open.
  await admin.from("client_invites").update({ revoked_at: now() }).eq("client_id", client.id).is("used_at", null).is("revoked_at", null);
  const token = newToken();
  const { error } = await admin.from("client_invites").insert({
    client_id: client.id,
    token_hash: hashToken(token),
    email: client.email,
    expires_at: new Date(Date.now() + valid * 86_400_000).toISOString(),
    created_by: viewer.id,
  });
  if (error) return fail(t("Couldn't create the link.", "Impossible de créer le lien."));
  refresh();
  return done(t(`Link ready, valid for ${valid} days.`, `Lien prêt, valide ${valid} jours.`), { link: `${await siteOrigin()}/join/${token}` });
}

// The seller copied, emailed, texted or shared the link: the seller's lane is done.
export async function markInviteSent(input: { clientId: string; via: "copy" | "email" | "sms" | "share" }): Promise<ActionResult> {
  await requireRole("admin", "seller");
  const t = await getT();
  if (!UUID.test(input.clientId) || !["copy", "email", "sms", "share"].includes(input.via)) return fail(t("Client not found.", "Client introuvable."));
  const admin = await agencyDb();
  const { data: invite } = await admin
    .from("client_invites")
    .select("id, sent_at")
    .eq("client_id", input.clientId)
    .is("revoked_at", null)
    .is("used_at", null)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (!invite) return fail(t("Create a link first.", "Créez d'abord un lien."));
  if (!invite.sent_at) await admin.from("client_invites").update({ sent_at: now(), sent_via: input.via }).eq("id", invite.id);
  refresh();
  return done();
}

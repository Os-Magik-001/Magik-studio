"use server";

import { refresh } from "next/cache";
import { requireApp } from "@/lib/brand-server";
import { contactById, crmViewer, sellers } from "@/lib/crm/data";
import { done, fail, text, type ActionResult } from "@/lib/action-result";
import { checkMailApp, disconnectMailbox, readMailbox, saveMailApp, searchContactMail, sendMail } from "@/lib/crm/mail";
import { getT } from "@/lib/i18n-server";

// Emails with contacts: a studio manager registers the studio's Microsoft app; each person links
// their own mailbox, reads a contact's emails in their file and writes from there.

export type FileEmail = { id: string; direction: "in" | "out"; from: string | null; to: string[]; subject: string | null; body: string | null; attachments: number; sentAt: string; by: string | null; link: string | null };

async function manager() {
  await requireApp("crm");
  const { viewer } = await crmViewer();
  return viewer.role === "admin" ? viewer : null;
}

export async function saveMailKeys(_: ActionResult, formData: FormData): Promise<ActionResult> {
  const t = await getT();
  const viewer = await manager();
  if (!viewer) return fail(t("Only a studio manager can set this up.", "Seul un gestionnaire du studio peut configurer ceci."));
  const app = { tenantId: text(formData, "tenant").trim().toLowerCase(), clientId: text(formData, "client").trim().toLowerCase(), secret: text(formData, "secret").trim() };
  if (!app.tenantId || !app.clientId || !app.secret) return fail(t("Paste the three values first.", "Collez d'abord les trois valeurs."));
  const problem = await checkMailApp(app);
  if (problem) return fail(t(problem));
  await saveMailApp(viewer.agencyId, app, viewer.id);
  refresh();
  return done();
}

// The studio's Microsoft app removed: every mailbox link goes with it (the emails already in the
// files stay).
export async function removeMailApp(): Promise<ActionResult> {
  const t = await getT();
  const viewer = await manager();
  if (!viewer) return fail(t("Only a studio manager can remove this.", "Seul un gestionnaire du studio peut retirer ceci."));
  const { db } = await crmViewer();
  await db.from("mail_boxes").delete().eq("agency_id", viewer.agencyId);
  await db.from("mail_apps").delete().eq("agency_id", viewer.agencyId);
  refresh();
  return done(t("Microsoft 365 is unlinked.", "Microsoft 365 est délié."));
}

export async function unlinkMyMailbox(): Promise<ActionResult> {
  const { viewer } = await crmViewer();
  const t = await getT();
  await disconnectMailbox(viewer.agencyId, viewer.id);
  refresh();
  return done(t("Your mailbox is unlinked. The emails already in the files stay.", "Votre boîte est déliée. Les courriels déjà dans les dossiers restent."));
}

// Every few minutes while the CRM is open: the person's new mail, into the contacts' files.
export async function checkMyMail(): Promise<number> {
  const { viewer } = await crmViewer();
  return readMailbox(viewer.agencyId, viewer.id).catch(() => 0);
}

async function fileEmails(leadId: string): Promise<FileEmail[]> {
  const { viewer, db } = await crmViewer();
  const [{ data }, people] = await Promise.all([
    db.from("lead_emails").select("id, direction, from_address, to_addresses, subject, body, attachments, sent_at, user_id, link").eq("lead_id", leadId).order("sent_at", { ascending: false }).limit(60),
    sellers(db),
  ]);
  return (data ?? []).map((e) => ({
    id: e.id,
    direction: e.direction === "out" ? "out" : "in",
    from: e.from_address,
    to: e.to_addresses,
    subject: e.subject,
    body: e.body,
    attachments: e.attachments,
    sentAt: e.sent_at,
    by: people.find((p) => p.id === e.user_id)?.name ?? null,
    // Outlook's own link opens only in the mailbox it came from.
    link: e.user_id === viewer.id ? e.link : null,
  }));
}

// A contact's emails: the team's mailboxes are searched for their address, then the file's list.
export async function contactEmails(leadId: string): Promise<FileEmail[]> {
  const { viewer, db } = await crmViewer();
  if (!(await contactById(db, leadId))) return [];
  await searchContactMail(viewer.agencyId, leadId).catch((e) => console.error("[mail] search", e));
  return fileEmails(leadId);
}

export async function sendContactEmail(leadId: string, subject: string, body: string): Promise<{ error: string } | { emails: FileEmail[] }> {
  const { viewer, db } = await crmViewer();
  const t = await getT();
  const contact = await contactById(db, leadId);
  if (!contact) return { error: t("That contact can't be found.", "Ce contact est introuvable.") };
  if (!contact.email) return { error: t("Add their email in Details first.", "Ajoutez d'abord son courriel dans Coordonnées.") };
  const s = String(subject ?? "").replace(/\s+/g, " ").trim().slice(0, 300);
  const b = String(body ?? "").trim().slice(0, 20_000);
  if (!s) return { error: t("Write a subject.", "Écrivez un objet.") };
  if (!b) return { error: t("Write the message.", "Écrivez le message.") };
  const problem = await sendMail(viewer.agencyId, viewer.id, contact.id, contact.email, s, b);
  if (problem) return { error: t(problem) };
  await db.from("leads").update({ last_contact_at: new Date().toISOString(), owner_id: contact.ownerId ?? viewer.id }).eq("id", contact.id);
  return { emails: await fileEmails(contact.id) };
}

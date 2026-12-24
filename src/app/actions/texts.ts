"use server";

import { contactById, crmViewer } from "@/lib/crm/data";
import { TEXT_MAX, textProblem, tidyText } from "@/lib/crm/texts";
import { siteOrigin } from "@/lib/invites";
import { phoneLine } from "@/lib/phone/line";
import { e164 } from "@/lib/phone/number";
import { readConversation, sendText as handToTwilio, type Conversation, type TextLine } from "@/lib/phone/texts";
import { getT } from "@/lib/i18n-server";

// Texting contacts from the CRM: sellers and the studio manager.

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// A contact's texts, oldest first (the last 100), and whether they asked for no more.
export async function conversation(leadId: string): Promise<Conversation | null> {
  if (!UUID.test(leadId)) return null;
  const { db } = await crmViewer();
  return readConversation(db, leadId);
}

// Someone read the contact's replies.
export async function readTexts(leadId: string) {
  if (!UUID.test(leadId)) return;
  const { db } = await crmViewer();
  await db.from("lead_messages").update({ read_at: new Date().toISOString() }).eq("lead_id", leadId).eq("direction", "in").is("read_at", null);
}

// A seller sends a text to a contact, from the studio's number.
export async function sendText(leadId: string, typed: string): Promise<{ error: string } | { line: TextLine }> {
  const { viewer, db } = await crmViewer();
  const t = await getT();
  const body = tidyText(typed);
  if (!body) return { error: t("Write the text first.", "Écrivez d'abord le texto.") };
  if (body.length > TEXT_MAX) return { error: t(`Keep it under ${TEXT_MAX} characters.`, `Gardez-le sous ${TEXT_MAX} caractères.`) };
  const [line, contact] = await Promise.all([phoneLine(viewer.agencyId), UUID.test(leadId) ? contactById(db, leadId) : null]);
  if (!contact) return { error: t("That contact can't be found.", "Ce contact est introuvable.") };
  if (!line?.number) return { error: t("The studio's phone isn't set up yet.", "Le téléphone du studio n'est pas encore configuré.") };
  if (line.trial) return { error: t(textProblem("21608")) };
  const to = e164(contact.phone);
  if (!to) return { error: t("Check this number. Outside Canada and the United States, start with + and the country code.", "Vérifiez ce numéro. Hors du Canada et des États-Unis, commencez par + et l'indicatif du pays.") };
  if (to === line.number) return { error: t(textProblem("21266")) };
  const { data: lead } = await db.from("leads").select("texts_stopped_at").eq("id", contact.id).maybeSingle();
  if (lead?.texts_stopped_at) return { error: t(textProblem("stopped")) };
  // A runaway loop or a stuck key: no seller writes thirty texts a minute.
  const { count } = await db.from("lead_messages").select("id", { count: "exact", head: true }).eq("seller_id", viewer.id).eq("direction", "out").gte("created_at", new Date(Date.now() - 60_000).toISOString());
  if ((count ?? 0) >= 30) return { error: t("That's a lot of texts in a minute. Wait a moment.", "Ça fait beaucoup de textos en une minute. Attendez un instant.") };

  const sent = await handToTwilio(viewer.agencyId, { ...line, number: line.number }, { leadId: contact.id, to, body, sellerId: viewer.id }, await siteOrigin());
  if (!sent) return { error: t("Couldn't send the text. Try again.", "Impossible d'envoyer le texto. Réessayez.") };
  if (sent.problem !== null) return { error: t(textProblem(sent.problem)) };
  return { line: { id: sent.id, direction: "out", body, media: 0, status: "sent", error: null, sellerId: viewer.id, at: new Date().toISOString(), unread: false, fromCell: false, byAgent: false } };
}

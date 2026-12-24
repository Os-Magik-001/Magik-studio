"use server";

import { refresh } from "next/cache";
import { after } from "next/server";
import { done, fail, text, type ActionResult } from "@/lib/action-result";
import { crmViewer } from "@/lib/crm/data";
import { runTextAgent } from "@/lib/crm/text-agent-run";
import { getT } from "@/lib/i18n-server";
import { siteOrigin } from "@/lib/invites";
import { isReady, phoneLine } from "@/lib/phone/line";
import { leaveLead } from "@/lib/phone/texts";

// The text agent (CRM > More > Text agent): the studio manager turns it on and says what the
// studio offers; anyone of the CRM can stop it for one contact.

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// On, it follows the leads that come in from now on, never the ones already there.
export async function switchTextAgent(on: boolean): Promise<ActionResult> {
  const { viewer, db } = await crmViewer();
  const t = await getT();
  if (viewer.role !== "admin") return fail(t("Only a studio manager can do this.", "Seul un gestionnaire du studio peut faire ça."));
  if (on) {
    const line = await phoneLine(viewer.agencyId);
    if (!isReady(line)) return fail(t("Set up the studio's phone first.", "Configurez d'abord le téléphone du studio."));
    if (line.trial) return fail(t("A trial Twilio account only texts numbers verified at Twilio. Upgrade the account first.", "Un compte Twilio d'essai ne texte que les numéros vérifiés chez Twilio. Passez d'abord au compte payant."));
  }
  const { error } = await db.from("text_agents").upsert({ active: on === true, ...(on ? { active_since: new Date().toISOString() } : {}), updated_by: viewer.id }, { onConflict: "agency_id" });
  if (error) return fail(t("Couldn't save.", "Impossible d'enregistrer."));
  if (on) {
    const origin = await siteOrigin();
    after(() => runTextAgent(viewer.agencyId, origin).catch((e) => console.error("[text agent] on", e)));
  }
  refresh();
  return done(on ? t("It writes to the next leads that come in.", "Il écrit aux prochains leads qui arrivent.") : t("It sends nothing more.", "Il n'envoie plus rien."));
}

export async function saveTextAgent(_: ActionResult, formData: FormData): Promise<ActionResult> {
  const { viewer, db } = await crmViewer();
  const t = await getT();
  if (viewer.role !== "admin") return fail(t("Only a studio manager can do this.", "Seul un gestionnaire du studio peut faire ça."));
  const offer = text(formData, "offer").slice(0, 600) || null;
  const { error } = await db.from("text_agents").upsert({ offer, link: formData.get("link") === "on", updated_by: viewer.id }, { onConflict: "agency_id" });
  if (error) return fail(t("Couldn't save.", "Impossible d'enregistrer."));
  refresh();
  return done(t("Saved.", "Enregistré."));
}

// No more texts to this contact, from the agent.
export async function stopTextAgent(leadId: string): Promise<ActionResult> {
  const { db } = await crmViewer();
  const t = await getT();
  if (!UUID.test(leadId)) return fail(t("That contact can't be found.", "Ce contact est introuvable."));
  await leaveLead(db, leadId, "manual");
  refresh();
  return done();
}

"use server";

import { refresh } from "next/cache";
import { requireApp } from "@/lib/brand-server";
import { crmViewer } from "@/lib/crm/data";
import { done, fail, text, type ActionResult } from "@/lib/action-result";
import { checkZohoApp, disconnectZoho, saveZohoApp, sendToZoho, zohoLink, zohoStages } from "@/lib/crm/zoho";
import { isZohoRegion, problemText } from "@/lib/crm/zoho-shape";
import { getT } from "@/lib/i18n-server";

// The studio's Zoho CRM: a manager links it; anyone in the CRM sends a contact over.

async function manager() {
  await requireApp("crm");
  const { viewer } = await crmViewer();
  return viewer.role === "admin" ? viewer : null;
}

// The client made at Zoho's API console: its region and two values, checked with Zoho first.
export async function saveZohoKeys(_: ActionResult, formData: FormData): Promise<ActionResult> {
  const t = await getT();
  const viewer = await manager();
  if (!viewer) return fail(t("Only a studio manager can link Zoho.", "Seul un gestionnaire du studio peut relier Zoho."));
  const region = text(formData, "region");
  const clientId = text(formData, "client_id").replace(/\s+/g, "");
  const clientSecret = text(formData, "client_secret").replace(/\s+/g, "");
  if (!isZohoRegion(region)) return fail(t("Pick where your Zoho account is.", "Choisissez où est votre compte Zoho."));
  if (!clientId || !clientSecret) return fail(t("Paste both values first.", "Collez d'abord les deux valeurs."));
  const problem = await checkZohoApp(region, clientId, clientSecret);
  if (problem) return fail(t(problem));
  await saveZohoApp(viewer.agencyId, { region, clientId, clientSecret }, viewer.id);
  refresh();
  return done();
}

// The Zoho stage a deal gets when its contact reaches the quote stage.
export async function saveQuoteStage(_: ActionResult, formData: FormData): Promise<ActionResult> {
  const t = await getT();
  const viewer = await manager();
  if (!viewer) return fail(t("Only a studio manager can change this.", "Seul un gestionnaire du studio peut changer ceci."));
  const stage = text(formData, "stage");
  const stages = await zohoStages(viewer.agencyId).catch(() => [] as string[]);
  if (!stages.includes(stage)) return fail(t("Pick one of Zoho's stages.", "Choisissez une des étapes de Zoho."));
  const { db } = await crmViewer();
  await db.from("zoho_links").update({ quote_stage: stage, updated_by: viewer.id }).eq("agency_id", viewer.agencyId);
  refresh();
  return done(t("Saved.", "Enregistré."));
}

export async function removeZoho(): Promise<ActionResult> {
  const t = await getT();
  const viewer = await manager();
  if (!viewer) return fail(t("Only a studio manager can unlink Zoho.", "Seul un gestionnaire du studio peut délier Zoho."));
  await disconnectZoho(viewer.agencyId, await zohoLink(viewer.agencyId));
  refresh();
  return done(t("Zoho is unlinked.", "Zoho est délié."));
}

// "Send to Zoho" on a contact's file: now, and the answer shown right there.
export async function sendContactToZoho(leadId: string): Promise<ActionResult> {
  const { viewer } = await crmViewer();
  const t = await getT();
  const sent = await sendToZoho(viewer.agencyId, leadId, t.lang);
  refresh();
  return "problem" in sent ? fail(t(problemText(sent.problem))) : done(t("Sent to Zoho.", "Envoyé dans Zoho."));
}

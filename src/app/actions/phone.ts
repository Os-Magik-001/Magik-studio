"use server";

import { refresh } from "next/cache";
import { getViewer, type Viewer } from "@/lib/auth";
import { getBrand, requireApp } from "@/lib/brand-server";
import { contactById, crmViewer } from "@/lib/crm/data";
import { siteOrigin } from "@/lib/invites";
import { done, fail, text, type ActionResult } from "@/lib/action-result";
import { checkAccount, closeLine, isReady, openLine, ownNumbers, phoneLine, saveAccount, type Line } from "@/lib/phone/line";
import { e164 } from "@/lib/phone/number";
import { voiceToken } from "@/lib/phone/wire";
import { caller, mayHear } from "@/lib/phone/caller";
import { serviceViewer, teamClient } from "@/lib/service/data";
import type { Db } from "@/lib/supabase/admin";
import type { T } from "@/lib/i18n";
import { inOrder } from "@/lib/crm/call-lines";
import { getT } from "@/lib/i18n-server";

// Calling from the app: a studio manager links the studio's phone line, sellers call their
// contacts, the team calls the clients.

async function manager() {
  await requireApp("crm");
  const viewer = await getViewer();
  return viewer.role === "admin" ? viewer : null;
}

// Step one: the account's two keys, checked with Twilio before they are kept.
export async function savePhoneAccount(_: ActionResult, formData: FormData): Promise<ActionResult> {
  const t = await getT();
  const viewer = await manager();
  if (!viewer) return fail(t("Only a studio manager can set up the phone.", "Seul un gestionnaire du studio peut configurer le téléphone."));
  const keys = { accountSid: text(formData, "sid").replace(/\s+/g, ""), authToken: text(formData, "token").replace(/\s+/g, "") };
  if (!keys.accountSid || !keys.authToken) return fail(t("Paste both values first.", "Collez d'abord les deux valeurs."));
  const account = await checkAccount(keys);
  if ("problem" in account) return fail(t(account.problem));
  await saveAccount(viewer.agencyId, keys, account.trial, viewer.id);
  refresh();
  return done();
}

// Step two: the number calls come from, and the phone that rings when people call it back.
export async function savePhoneNumber(_: ActionResult, formData: FormData): Promise<ActionResult> {
  const t = await getT();
  const viewer = await manager();
  if (!viewer) return fail(t("Only a studio manager can set up the phone.", "Seul un gestionnaire du studio peut configurer le téléphone."));
  const line = await phoneLine(viewer.agencyId);
  if (!line) return fail(t("Paste the account's keys first.", "Collez d'abord les clés du compte."));
  const own = await ownNumbers(line);
  if ("problem" in own) return fail(t(own.problem));
  const pick = own.numbers.find((n) => n.sid === text(formData, "number"));
  if (!pick) return fail(t("Pick a number.", "Choisissez un numéro."));
  const typed = text(formData, "forward");
  const forward = e164(typed);
  if (typed && !forward) return fail(t("Check the phone number for call-backs.", "Vérifiez le numéro pour les rappels."));
  if (forward === pick.number) return fail(t("Call-backs must ring another phone than this number.", "Les rappels doivent sonner sur un autre téléphone que ce numéro."));
  const problem = await openLine(viewer.agencyId, line, pick, forward, await siteOrigin(), (await getBrand()).studio, viewer.id);
  if (problem) return fail(t(problem));
  refresh();
  return done(t("Saved. Your team can call and text from the CRM.", "Enregistré. Votre équipe peut appeler et texter depuis le CRM."));
}

// A copy of each call kept in the contact's or the client's file (copy), and what was said written
// down and summed up beside it (words), or not.
export async function setRecording(what: "copy" | "words", on: boolean): Promise<ActionResult> {
  const t = await getT();
  const viewer = await manager();
  if (!viewer) return fail(t("Only a studio manager can change this.", "Seul un gestionnaire du studio peut changer ceci."));
  const { db } = await crmViewer();
  const { error } = await db.from("phone_lines").update({ ...(what === "words" ? { transcribe_calls: on === true } : { record_calls: on === true }), updated_by: viewer.id }).eq("agency_id", viewer.agencyId);
  if (error) return fail(t("Couldn't save.", "Impossible d'enregistrer."));
  refresh();
  if (what === "words") return done(on ? t("Calls are summed up from now on.", "Les appels sont résumés à partir de maintenant.") : t("Calls are no longer summed up.", "Les appels ne sont plus résumés."));
  return done(on ? t("A copy of each call is kept from now on.", "Une copie de chaque appel est gardée à partir de maintenant.") : t("Calls are no longer recorded.", "Les appels ne sont plus enregistrés."));
}

export async function removePhone(): Promise<ActionResult> {
  const t = await getT();
  const viewer = await manager();
  if (!viewer) return fail(t("Only a studio manager can remove the phone.", "Seul un gestionnaire du studio peut retirer le téléphone."));
  await closeLine(viewer.agencyId, await phoneLine(viewer.agencyId));
  refresh();
  return done(t("The phone is removed.", "Le téléphone est retiré."));
}

type Started = { error: string } | { callId: string; token: string; recorded: boolean };

// The call is written down with the person's own number, and the browser gets a pass to place
// it: Twilio then asks the server whom to ring (/api/phone/dial).
async function place(db: Db, viewer: Viewer, t: T, line: Line | null, phone: string | null, who: { lead_id: string } | { client_id: string }): Promise<Started> {
  if (!isReady(line)) return { error: t("The studio's phone isn't set up yet.", "Le téléphone du studio n'est pas encore configuré.") };
  const number = e164(phone);
  if (!number) return { error: t("Check this number. Outside Canada and the United States, start with + and the country code.", "Vérifiez ce numéro. Hors du Canada et des États-Unis, commencez par + et l'indicatif du pays.") };
  if (number === line.number) return { error: t("That's the studio's own number.", "C'est le numéro du studio.") };
  const { data, error } = await db.from("phone_calls").insert({ ...who, seller_id: viewer.id, number }).select("id").maybeSingle();
  if (error || !data) return { error: t("Couldn't start the call. Try again.", "Impossible de lancer l'appel. Réessayez.") };
  return { callId: data.id, token: voiceToken(line, viewer.id.replace(/-/g, "_")), recorded: line.recordCalls };
}

// A seller calls a contact of the CRM.
export async function startCall(leadId: string): Promise<Started> {
  const { viewer, db } = await crmViewer();
  const t = await getT();
  const [line, contact] = await Promise.all([phoneLine(viewer.agencyId), contactById(db, leadId)]);
  if (!contact) return { error: t("That contact can't be found.", "Ce contact est introuvable.") };
  const started = await place(db, viewer, t, line, contact.phone, { lead_id: contact.id });
  // A lead nobody has is now this seller's: it leaves the others' lists, and isn't called twice.
  if ("callId" in started && !contact.ownerId) await db.from("leads").update({ owner_id: viewer.id }).eq("id", contact.id).is("owner_id", null);
  return started;
}

// Someone of the team calls a client, at the number they asked to be called at.
export async function startClientCall(clientId: string): Promise<Started> {
  const { viewer, db } = await serviceViewer();
  const t = await getT();
  const client = await teamClient(clientId);
  if (!client) return { error: t("That client can't be found.", "Ce client est introuvable.") };
  const [line, { data: asked }] = await Promise.all([phoneLine(viewer.agencyId), db.from("support_requests").select("phone").eq("client_id", client.id).eq("status", "open").maybeSingle()]);
  return place(db, viewer, t, line, asked?.phone ?? client.phone, { client_id: client.id });
}

// How a call the viewer placed went, as the phone network says.
export async function callOutcome(callId: string): Promise<{ status: string; seconds: number } | null> {
  const { viewer, db } = await caller();
  if (!/^[0-9a-f-]{36}$/i.test(callId)) return null;
  const { data } = await db.from("phone_calls").select("status, seconds").eq("id", callId).eq("seller_id", viewer.id).maybeSingle();
  return data;
}

// What was said on a recorded call, line by line, for whoever may hear it.
export async function callTranscript(callId: string): Promise<{ who: "seller" | "contact"; said: string }[] | null> {
  const { viewer, db } = await caller();
  if (!/^[0-9a-f-]{36}$/i.test(callId)) return null;
  const { data: call } = await db.from("phone_calls").select("seller_id, client_id").eq("id", callId).maybeSingle();
  if (!call || !mayHear(viewer, call)) return null;
  const { data } = await db.from("call_lines").select("track, seq, said, said_at").eq("phone_call_id", callId).limit(2000);
  return inOrder(data ?? []).map((l) => ({ who: l.track === "seller" ? ("seller" as const) : ("contact" as const), said: l.said }));
}

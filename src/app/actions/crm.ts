"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { requireRole } from "@/lib/auth";
import { deliver } from "@/lib/notify";
import { removeLead } from "@/lib/remove";
import { agencyDb } from "@/lib/supabase/agency";
import { done, fail, optionalText, text, type ActionResult } from "@/lib/action-result";
import { bookingCalendar, busyFor, contactById, crmViewer, sellers, slugOf } from "@/lib/crm/data";
import { isFree, validZone } from "@/lib/crm/slots";
import { leaveLead } from "@/lib/phone/texts";
import { DAYS, LENGTHS, OUTCOMES, fullName, isClosed, isOutcome, isStage, minutesOf, type Hours } from "@/lib/crm/types";
import { getT } from "@/lib/i18n-server";
import { l } from "@/lib/i18n";
import { sendOnQuote } from "@/lib/crm/zoho";

// The CRM's actions. Everything a seller does to a contact goes through crmViewer() (the studio
// manager and sellers only). Booking a call from a seller's public link is the one thing
// anyone can do, without an account.

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const future = (value: string) => {
  const t = Date.parse(value);
  return Number.isFinite(t) ? new Date(t).toISOString() : null;
};

// A new contact, or a change to one.
export async function saveContact(_: ActionResult, formData: FormData): Promise<ActionResult> {
  const { viewer, db } = await crmViewer();
  const t = await getT();
  const id = text(formData, "leadId");
  const firstName = text(formData, "firstName").slice(0, 80);
  const lastName = optionalText(formData, "lastName")?.slice(0, 80) ?? null;
  const email = optionalText(formData, "email")?.toLowerCase().slice(0, 200) ?? null;
  const phone = optionalText(formData, "phone")?.slice(0, 40) ?? null;
  if (!firstName) return fail(t("Add their first name.", "Ajoutez son prénom."));
  if (!email && !phone) return fail(t("Add a phone number or an email.", "Ajoutez un numéro de téléphone ou un courriel."));
  if (email && !EMAIL.test(email)) return fail(t("Check the email address.", "Vérifiez l'adresse courriel."));
  const business = text(formData, "business").slice(0, 160) || [firstName, lastName].filter(Boolean).join(" ");
  // "2,000.50" or, in French, "2 000,50": a comma before one or two last digits marks the cents.
  const amount = Number(text(formData, "value").replace(/\s/g, "").replace(/,(\d{1,2})$/, ".$1").replace(/[^\d.]/g, ""));
  const value = text(formData, "value") && Number.isFinite(amount) ? Math.round(Math.min(amount, 1e9) * 100) : null;
  const owner = text(formData, "ownerId");
  const people = await sellers(db);
  const ownerId = people.some((p) => p.id === owner) ? owner : null;
  const fields = { first_name: firstName, last_name: lastName, business, email, phone, value_cents: value, owner_id: ownerId, notes: optionalText(formData, "notes")?.slice(0, 4000) ?? null };

  if (id) {
    if (!UUID.test(id)) return fail(t("That contact can't be found.", "Ce contact est introuvable."));
    const { error } = await db.from("leads").update(fields).eq("id", id);
    if (error) return fail(t("Couldn't save.", "Impossible d'enregistrer."));
    refresh();
    return done(t("Saved.", "Enregistré."));
  }
  const { data, error } = await db
    .from("leads")
    .insert({ ...fields, owner_id: ownerId ?? viewer.id, source: "manual" })
    .select("id")
    .maybeSingle();
  if (error || !data) return fail(t("Couldn't add the contact.", "Impossible d'ajouter le contact."));
  redirect(`/crm/contacts/${data.id}`);
}

// A contact moves to another column of the pipeline.
export async function moveContact(leadId: string, stage: string): Promise<ActionResult> {
  const { viewer, db } = await crmViewer();
  const t = await getT();
  if (!UUID.test(leadId) || !isStage(stage)) return fail(t("Pick where this contact stands.", "Choisissez où en est ce contact."));
  const { data: before } = await db.from("leads").select("status").eq("id", leadId).maybeSingle();
  const { error } = await db.from("leads").update({ status: stage, ...(isClosed(stage) ? { follow_up_at: null } : {}) }).eq("id", leadId);
  if (error) return fail(t("Couldn't move it.", "Impossible de le déplacer."));
  if (stage !== "new") await leaveLead(db, leadId, "stage");
  // A quote went out: the contact goes to the studio's Zoho, for the invoicing done there.
  if (stage === "quote" && before?.status !== "quote") {
    const agencyId = viewer.agencyId;
    after(() => sendOnQuote(agencyId, leadId));
  }
  refresh();
  return done();
}

// When to call a contact next (null: no reminder).
export async function setFollowUp(leadId: string, when: string | null): Promise<ActionResult> {
  const { viewer, db } = await crmViewer();
  const t = await getT();
  if (!UUID.test(leadId)) return fail(t("That contact can't be found.", "Ce contact est introuvable."));
  const at = when ? future(when) : null;
  if (when && !at) return fail(t("Pick a date and a time.", "Choisissez une date et une heure."));
  const contact = await contactById(db, leadId);
  if (!contact) return fail(t("That contact can't be found.", "Ce contact est introuvable."));
  const { error } = await db.from("leads").update({ follow_up_at: at, owner_id: contact.ownerId ?? viewer.id }).eq("id", leadId);
  if (error) return fail(t("Couldn't save.", "Impossible d'enregistrer."));
  refresh();
  return done();
}

export type CallReport = { leadId: string; outcome: string; seconds: number; notes: string; followUpAt: string | null; meeting: { startsAt: string; minutes: number } | null; phoneCallId?: string | null };

// A call is written down. It moves the contact along (a first call makes it "contacted", a
// meeting "booked", a no "lost"), sets when to call again, and puts a booked meeting in the
// seller's calendar. A contact nobody owned becomes the caller's.
export async function logCall(report: CallReport): Promise<ActionResult> {
  const { viewer, db } = await crmViewer();
  const t = await getT();
  if (!isOutcome(report.outcome)) return fail(t("Pick how the call went.", "Choisissez comment s'est passé l'appel."));
  const contact = await contactById(db, report.leadId);
  if (!contact) return fail(t("That contact can't be found.", "Ce contact est introuvable."));
  const outcome = OUTCOMES.find((o) => o.id === report.outcome)!;
  const meeting = outcome.id === "booked" ? report.meeting : null;
  const meetingStart = meeting ? future(meeting.startsAt) : null;
  if (outcome.id === "booked" && !meetingStart) return fail(t("Pick the day and time of the meeting.", "Choisissez le jour et l'heure du rendez-vous."));
  const notes = String(report.notes ?? "").trim().slice(0, 4000) || null;
  const now = new Date().toISOString();
  // Placed from the app: how long they talked is what the phone network says.
  const { data: placed } = report.phoneCallId && UUID.test(report.phoneCallId) ? await db.from("phone_calls").select("id, status, seconds, created_at").eq("id", report.phoneCallId).eq("lead_id", contact.id).eq("seller_id", viewer.id).maybeSingle() : { data: null };
  const seconds = placed?.status === "completed" ? placed.seconds : Math.max(0, Math.min(86_400, Math.round(Number(report.seconds) || 0)));

  const { error } = await db.from("lead_calls").insert({ lead_id: contact.id, seller_id: viewer.id, outcome: outcome.id, seconds, notes, called_at: placed?.created_at ?? now, phone_call_id: placed?.id ?? null });
  if (error?.code === "23505") return fail(t("This call is already saved.", "Cet appel est déjà enregistré."));
  if (error) return fail(t("Couldn't save the call.", "Impossible d'enregistrer l'appel."));

  // A deal already settled keeps its place, except that a meeting or a clear no says more; a
  // meeting doesn't take back a quote already sent.
  const settled = isClosed(contact.status);
  const status =
    outcome.id === "booked" ? (contact.status === "quote" ? "quote" : "call_booked") : outcome.id === "not_interested" ? "lost" : outcome.id === "not_qualified" ? "unqualified" : settled || !outcome.stage ? contact.status : contact.status === "new" ? "contacted" : contact.status;
  const followUp = outcome.again && report.followUpAt ? future(report.followUpAt) : null;
  await db.from("leads").update({ status, last_contact_at: now, follow_up_at: followUp, owner_id: contact.ownerId ?? viewer.id }).eq("id", contact.id);

  if (outcome.id !== "no_answer" && outcome.id !== "voicemail") await leaveLead(db, contact.id, "team");

  if (meeting && meetingStart) {
    const minutes = (LENGTHS as readonly number[]).includes(meeting.minutes) ? meeting.minutes : 30;
    const name = fullName({ first_name: contact.firstName, last_name: contact.lastName });
    await db.from("calendar_events").insert({
      owner_id: viewer.id,
      title: t(`Meeting with ${name}`, `Rendez-vous avec ${name}`).slice(0, 200),
      description: [contact.business !== name ? contact.business : null, contact.phone, contact.email, notes].filter(Boolean).join("\n").slice(0, 4000) || null,
      starts_at: meetingStart,
      ends_at: new Date(Date.parse(meetingStart) + minutes * 60_000).toISOString(),
      color: "green",
      lead_id: contact.id,
    });
  }
  refresh();
  return done(t("Saved.", "Enregistré."));
}

// A contact removed for good, with its calls. The studio manager's.
export async function deleteContact(_: ActionResult, formData: FormData): Promise<ActionResult> {
  await requireRole("admin");
  const t = await getT();
  const id = text(formData, "leadId");
  if (!UUID.test(id) || !(await removeLead(await agencyDb(), id))) return fail(t("Couldn't delete this contact. Reload the page and try again.", "Impossible de supprimer ce contact. Rechargez la page et réessayez."));
  return done();
}

// A seller's own booking calendar: its link, the length of a call, and the hours they take
// calls in.
export async function saveBookingCalendar(_: ActionResult, formData: FormData): Promise<ActionResult> {
  const { viewer, db } = await crmViewer();
  const t = await getT();
  const slug = slugOf(text(formData, "slug"));
  if (slug.length < 2) return fail(t("Give your link a name of at least two letters.", "Donnez à votre lien un nom d'au moins deux lettres."));
  const title = text(formData, "title").slice(0, 80);
  if (!title) return fail(t("Say what people are booking.", "Dites ce que les gens réservent."));
  const minutes = Number(text(formData, "minutes"));
  if (!(LENGTHS as readonly number[]).includes(minutes)) return fail(t("Pick how long a call is.", "Choisissez la durée d'un appel."));
  const timezone = text(formData, "timezone");
  if (!validZone(timezone)) return fail(t("Your time zone couldn't be read. Reload the page and try again.", "Impossible de lire votre fuseau horaire. Rechargez la page et réessayez."));
  const hours: Hours = {};
  for (const day of DAYS) {
    if (text(formData, `${day}On`) !== "1") continue;
    const from = minutesOf(text(formData, `${day}From`));
    const to = minutesOf(text(formData, `${day}To`));
    if (!Number.isFinite(from) || !Number.isFinite(to) || to - from < minutes) return fail(t("On each day you take calls, the end must come after the start.", "Pour chaque jour d'appels, la fin doit venir après le début."));
    hours[day] = [from, to];
  }
  const active = text(formData, "active") === "1";
  if (active && !Object.keys(hours).length) return fail(t("Tick at least one day to open your link.", "Cochez au moins un jour pour ouvrir votre lien."));
  const { data: taken } = await db.from("seller_calendars").select("profile_id").eq("slug", slug).neq("profile_id", viewer.id).maybeSingle();
  if (taken) return fail(t("Someone in the studio already uses that link name. Pick another.", "Quelqu'un du studio utilise déjà ce nom de lien. Choisissez-en un autre."));
  const { error } = await db.from("seller_calendars").upsert(
    { profile_id: viewer.id, slug, title, minutes, hours, timezone, notice_hours: Math.max(0, Math.min(168, Math.round(Number(text(formData, "notice")) || 0))), days_ahead: Math.max(1, Math.min(90, Math.round(Number(text(formData, "ahead")) || 21))), active },
    { onConflict: "profile_id" },
  );
  if (error) return fail(t("Couldn't save your calendar.", "Impossible d'enregistrer votre calendrier."));
  refresh();
  return done(active ? t("Saved. Your link is open.", "Enregistré. Votre lien est ouvert.") : t("Saved. Your link is closed for now.", "Enregistré. Votre lien est fermé pour l'instant."));
}

// Someone picks a time on a seller's link. The slot is checked again here, the person becomes a
// contact (or the one with that email is found), the call goes into the seller's calendar, and
// the seller is told.
export async function bookCall(_: ActionResult, formData: FormData): Promise<ActionResult> {
  const db = await agencyDb();
  const t = await getT();
  // A field people never see: bots fill it. They get a thank-you, and nothing is kept.
  if (text(formData, "website")) return done(undefined, { start: text(formData, "start") });
  const calendar = await bookingCalendar(db, { slug: slugOf(text(formData, "slug")) });
  if (!calendar?.active) return fail(t("This booking link is closed.", "Ce lien de réservation est fermé."));
  const start = Number(text(formData, "start"));
  const firstName = text(formData, "firstName").slice(0, 80);
  const lastName = optionalText(formData, "lastName")?.slice(0, 80) ?? null;
  const email = text(formData, "email").toLowerCase().slice(0, 200);
  const phone = text(formData, "phone").slice(0, 40);
  if (!firstName) return fail(t("Add your first name.", "Ajoutez votre prénom."));
  if (!EMAIL.test(email)) return fail(t("Check your email address.", "Vérifiez votre adresse courriel."));
  if (phone.replace(/\D/g, "").length < 7) return fail(t("Add a phone number we can reach you at.", "Ajoutez un numéro où vous joindre."));

  const now = Date.now();
  // Far more than a studio's links get in an hour: beyond it, something is filling them in.
  const { count } = await db.from("calendar_events").select("id", { count: "exact", head: true }).not("lead_id", "is", null).gte("created_at", new Date(now - 3_600_000).toISOString());
  if ((count ?? 0) >= 60) return fail(t("Too many bookings at once. Try again in a little while.", "Trop de réservations en même temps. Réessayez dans un moment."));
  const busy = await busyFor(db, calendar.profileId, now, now + (calendar.daysAhead + 2) * 86_400_000);
  if (!Number.isFinite(start) || !isFree(start, { hours: calendar.hours, timezone: calendar.timezone, minutes: calendar.minutes, noticeHours: calendar.noticeHours, daysAhead: calendar.daysAhead, busy, now })) {
    return fail(t("That time was just taken. Pick another one.", "Cette heure vient d'être prise. Choisissez-en une autre."));
  }

  const note = optionalText(formData, "note")?.slice(0, 1000) ?? null;
  const name = [firstName, lastName].filter(Boolean).join(" ");
  let { data: lead } = await db.from("leads").select("id, status, owner_id").eq("email", email).order("created_at", { ascending: false }).limit(1).maybeSingle();
  if (lead) {
    await db.from("leads").update({ phone, owner_id: lead.owner_id ?? calendar.profileId, ...(lead.status === "new" || lead.status === "contacted" ? { status: "call_booked" } : {}) }).eq("id", lead.id);
  } else {
    ({ data: lead } = await db.from("leads").insert({ first_name: firstName, last_name: lastName, business: name, email, phone, status: "call_booked", owner_id: calendar.profileId, source: "booking", notes: note }).select("id, status, owner_id").maybeSingle());
  }
  const { error } = await db.from("calendar_events").insert({
    owner_id: calendar.profileId,
    title: `${calendar.title}: ${name}`.slice(0, 200),
    description: [phone, email, note].filter(Boolean).join("\n"),
    starts_at: new Date(start).toISOString(),
    ends_at: new Date(start + calendar.minutes * 60_000).toISOString(),
    color: "green",
    lead_id: lead?.id ?? null,
  });
  if (error) return fail(t("Couldn't book that time. Try again.", "Impossible de réserver cette heure. Réessayez."));
  const when = (locale: string) => new Intl.DateTimeFormat(locale, { timeZone: calendar.timezone, weekday: "long", month: "long", day: "numeric", hour: "numeric", minute: "2-digit" }).format(start);
  await deliver([{ user_id: calendar.profileId, kind: "crm_booking", title: l(`${name} booked: ${calendar.title}`, `${name} a réservé : ${calendar.title}`), body: l(`${when("en-CA")} · ${phone}`, `${when("fr-CA")} · ${phone}`) }]).catch(() => null);
  return done(undefined, { start: String(start) });
}

// A comment on a call: the studio manager's feedback, or the caller's answer to it. Each tells
// the other side.
export async function commentOnCall(_: ActionResult, formData: FormData): Promise<ActionResult> {
  const { viewer, db } = await crmViewer();
  const t = await getT();
  const callId = text(formData, "callId");
  const body = text(formData, "body").slice(0, 2000);
  if (!UUID.test(callId)) return fail(t("That call can't be found.", "Cet appel est introuvable."));
  if (!body) return fail(t("Write your comment first.", "Écrivez d'abord votre commentaire."));
  const { data: call } = await db.from("lead_calls").select("id, seller_id, leads(first_name, last_name)").eq("id", callId).maybeSingle();
  // The manager comments on any call; a seller only on their own.
  if (!call || (viewer.role !== "admin" && call.seller_id !== viewer.id)) return fail(t("That call can't be found.", "Cet appel est introuvable."));
  const { error } = await db.from("lead_call_comments").insert({ call_id: call.id, author_id: viewer.id, body });
  if (error) return fail(t("Couldn't save your comment.", "Impossible d'enregistrer votre commentaire."));

  const { data: thread } = await db.from("lead_call_comments").select("author_id").eq("call_id", call.id);
  const tell = new Set<string>([call.seller_id, ...(thread ?? []).map((c) => c.author_id)].filter((id): id is string => !!id && id !== viewer.id));
  const contact = call.leads ? fullName(call.leads) : null;
  const who = (viewer.fullName ?? viewer.email).split(/\s+/)[0];
  await deliver([...tell].map((user_id) => ({ user_id, kind: "crm_comment", title: l(`${who} commented on the call with ${contact ?? "a contact"}`, `${who} a commenté l'appel avec ${contact ?? "un contact"}`), body: body.slice(0, 140) }))).catch(() => null);
  refresh();
  return done();
}


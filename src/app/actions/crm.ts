"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { requireRole } from "@/lib/auth";
import { deliver } from "@/lib/notify";
import { agencyDb } from "@/lib/supabase/agency";
import { done, fail, optionalText, text, type ActionResult } from "@/lib/action-result";
import { bookingCalendar, busyFor, contactById, crmViewer, sellers, slugOf } from "@/lib/crm/data";
import { isFree, validZone } from "@/lib/crm/slots";
import { DAYS, LENGTHS, OUTCOMES, fullName, isOutcome, isStage, minutesOf, type Hours } from "@/lib/crm/types";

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
  const id = text(formData, "leadId");
  const firstName = text(formData, "firstName").slice(0, 80);
  const lastName = optionalText(formData, "lastName")?.slice(0, 80) ?? null;
  const email = optionalText(formData, "email")?.toLowerCase().slice(0, 200) ?? null;
  const phone = optionalText(formData, "phone")?.slice(0, 40) ?? null;
  if (!firstName) return fail("Add their first name.");
  if (!email && !phone) return fail("Add a phone number or an email.");
  if (email && !EMAIL.test(email)) return fail("Check the email address.");
  const business = text(formData, "business").slice(0, 160) || [firstName, lastName].filter(Boolean).join(" ");
  const amount = Number(text(formData, "value").replace(/[^\d.]/g, ""));
  const value = text(formData, "value") && Number.isFinite(amount) ? Math.round(Math.min(amount, 1e9) * 100) : null;
  const owner = text(formData, "ownerId");
  const people = await sellers(db);
  const ownerId = people.some((p) => p.id === owner) ? owner : null;
  const fields = { first_name: firstName, last_name: lastName, business, email, phone, value_cents: value, owner_id: ownerId, notes: optionalText(formData, "notes")?.slice(0, 4000) ?? null };

  if (id) {
    if (!UUID.test(id)) return fail("That contact can't be found.");
    const { error } = await db.from("leads").update(fields).eq("id", id);
    if (error) return fail("Couldn't save.");
    refresh();
    return done("Saved.");
  }
  const { data, error } = await db
    .from("leads")
    .insert({ ...fields, owner_id: ownerId ?? viewer.id, source: "manual" })
    .select("id")
    .maybeSingle();
  if (error || !data) return fail("Couldn't add the contact.");
  redirect(`/crm/contacts/${data.id}`);
}

// A contact moves to another column of the pipeline.
export async function moveContact(leadId: string, stage: string): Promise<ActionResult> {
  const { db } = await crmViewer();
  if (!UUID.test(leadId) || !isStage(stage)) return fail("Pick where this contact stands.");
  const { error } = await db.from("leads").update({ status: stage, ...(stage === "won" || stage === "lost" ? { follow_up_at: null } : {}) }).eq("id", leadId);
  if (error) return fail("Couldn't move it.");
  refresh();
  return done();
}

// When to call a contact next (null: no reminder).
export async function setFollowUp(leadId: string, when: string | null): Promise<ActionResult> {
  const { viewer, db } = await crmViewer();
  if (!UUID.test(leadId)) return fail("That contact can't be found.");
  const at = when ? future(when) : null;
  if (when && !at) return fail("Pick a date and a time.");
  const contact = await contactById(db, leadId);
  if (!contact) return fail("That contact can't be found.");
  const { error } = await db.from("leads").update({ follow_up_at: at, owner_id: contact.ownerId ?? viewer.id }).eq("id", leadId);
  if (error) return fail("Couldn't save.");
  refresh();
  return done();
}

export type CallReport = { leadId: string; outcome: string; seconds: number; notes: string; followUpAt: string | null; meeting: { startsAt: string; minutes: number } | null };

// A call is written down. It moves the contact along (a first call makes it "contacted", a
// meeting "booked", a no "lost"), sets when to call again, and puts a booked meeting in the
// seller's calendar. A contact nobody owned becomes the caller's.
export async function logCall(report: CallReport): Promise<ActionResult> {
  const { viewer, db } = await crmViewer();
  if (!isOutcome(report.outcome)) return fail("Pick how the call went.");
  const contact = await contactById(db, report.leadId);
  if (!contact) return fail("That contact can't be found.");
  const outcome = OUTCOMES.find((o) => o.id === report.outcome)!;
  const meeting = outcome.id === "booked" ? report.meeting : null;
  const meetingStart = meeting ? future(meeting.startsAt) : null;
  if (outcome.id === "booked" && !meetingStart) return fail("Pick the day and time of the meeting.");
  const notes = String(report.notes ?? "").trim().slice(0, 4000) || null;
  const now = new Date().toISOString();

  const { error } = await db.from("lead_calls").insert({ lead_id: contact.id, seller_id: viewer.id, outcome: outcome.id, seconds: Math.max(0, Math.min(86_400, Math.round(Number(report.seconds) || 0))), notes, called_at: now });
  if (error) return fail("Couldn't save the call.");

  // A deal already won or lost keeps its place, except that a meeting or a clear no says more.
  const settled = contact.status === "won" || contact.status === "lost";
  const status = outcome.id === "booked" ? "call_booked" : outcome.id === "not_interested" ? "lost" : settled || !outcome.stage ? contact.status : contact.status === "new" ? "contacted" : contact.status;
  const followUp = outcome.again && report.followUpAt ? future(report.followUpAt) : null;
  await db.from("leads").update({ status, last_contact_at: now, follow_up_at: followUp, owner_id: contact.ownerId ?? viewer.id }).eq("id", contact.id);

  if (meeting && meetingStart) {
    const minutes = (LENGTHS as readonly number[]).includes(meeting.minutes) ? meeting.minutes : 30;
    const name = fullName({ first_name: contact.firstName, last_name: contact.lastName });
    await db.from("calendar_events").insert({
      owner_id: viewer.id,
      title: `Meeting with ${name}`.slice(0, 200),
      description: [contact.business !== name ? contact.business : null, contact.phone, contact.email, notes].filter(Boolean).join("\n").slice(0, 4000) || null,
      starts_at: meetingStart,
      ends_at: new Date(Date.parse(meetingStart) + minutes * 60_000).toISOString(),
      color: "green",
      lead_id: contact.id,
    });
  }
  refresh();
  return done("Saved.");
}

// A contact removed for good, with its calls. The studio manager's.
export async function deleteContact(formData: FormData) {
  await requireRole("admin");
  const id = text(formData, "leadId");
  if (!UUID.test(id)) return;
  await (await agencyDb()).from("leads").delete().eq("id", id);
  redirect("/crm/contacts");
}

// A seller's own booking calendar: its link, the length of a call, and the hours they take
// calls in.
export async function saveBookingCalendar(_: ActionResult, formData: FormData): Promise<ActionResult> {
  const { viewer, db } = await crmViewer();
  const slug = slugOf(text(formData, "slug"));
  if (slug.length < 2) return fail("Give your link a name of at least two letters.");
  const title = text(formData, "title").slice(0, 80);
  if (!title) return fail("Say what people are booking.");
  const minutes = Number(text(formData, "minutes"));
  if (!(LENGTHS as readonly number[]).includes(minutes)) return fail("Pick how long a call is.");
  const timezone = text(formData, "timezone");
  if (!validZone(timezone)) return fail("Your time zone couldn't be read. Reload the page and try again.");
  const hours: Hours = {};
  for (const day of DAYS) {
    if (text(formData, `${day}On`) !== "1") continue;
    const from = minutesOf(text(formData, `${day}From`));
    const to = minutesOf(text(formData, `${day}To`));
    if (!Number.isFinite(from) || !Number.isFinite(to) || to - from < minutes) return fail("On each day you take calls, the end must come after the start.");
    hours[day] = [from, to];
  }
  const active = text(formData, "active") === "1";
  if (active && !Object.keys(hours).length) return fail("Tick at least one day to open your link.");
  const { data: taken } = await db.from("seller_calendars").select("profile_id").eq("slug", slug).neq("profile_id", viewer.id).maybeSingle();
  if (taken) return fail("Someone in the studio already uses that link name. Pick another.");
  const { error } = await db.from("seller_calendars").upsert(
    { profile_id: viewer.id, slug, title, minutes, hours, timezone, notice_hours: Math.max(0, Math.min(168, Math.round(Number(text(formData, "notice")) || 0))), days_ahead: Math.max(1, Math.min(90, Math.round(Number(text(formData, "ahead")) || 21))), active },
    { onConflict: "profile_id" },
  );
  if (error) return fail("Couldn't save your calendar.");
  refresh();
  return done(active ? "Saved. Your link is open." : "Saved. Your link is closed for now.");
}

// Someone picks a time on a seller's link. The slot is checked again here, the person becomes a
// contact (or the one with that email is found), the call goes into the seller's calendar, and
// the seller is told.
export async function bookCall(_: ActionResult, formData: FormData): Promise<ActionResult> {
  const db = await agencyDb();
  // A field people never see: bots fill it. They get a thank-you, and nothing is kept.
  if (text(formData, "website")) return done(undefined, { start: text(formData, "start") });
  const calendar = await bookingCalendar(db, { slug: slugOf(text(formData, "slug")) });
  if (!calendar?.active) return fail("This booking link is closed.");
  const start = Number(text(formData, "start"));
  const firstName = text(formData, "firstName").slice(0, 80);
  const lastName = optionalText(formData, "lastName")?.slice(0, 80) ?? null;
  const email = text(formData, "email").toLowerCase().slice(0, 200);
  const phone = text(formData, "phone").slice(0, 40);
  if (!firstName) return fail("Add your first name.");
  if (!EMAIL.test(email)) return fail("Check your email address.");
  if (phone.replace(/\D/g, "").length < 7) return fail("Add a phone number we can reach you at.");

  const now = Date.now();
  // Far more than a studio's links get in an hour: beyond it, something is filling them in.
  const { count } = await db.from("calendar_events").select("id", { count: "exact", head: true }).not("lead_id", "is", null).gte("created_at", new Date(now - 3_600_000).toISOString());
  if ((count ?? 0) >= 60) return fail("Too many bookings at once. Try again in a little while.");
  const busy = await busyFor(db, calendar.profileId, now, now + (calendar.daysAhead + 2) * 86_400_000);
  if (!Number.isFinite(start) || !isFree(start, { hours: calendar.hours, timezone: calendar.timezone, minutes: calendar.minutes, noticeHours: calendar.noticeHours, daysAhead: calendar.daysAhead, busy, now })) {
    return fail("That time was just taken. Pick another one.");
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
  if (error) return fail("Couldn't book that time. Try again.");
  const when = new Intl.DateTimeFormat("en-CA", { timeZone: calendar.timezone, weekday: "long", month: "long", day: "numeric", hour: "numeric", minute: "2-digit" }).format(start);
  await deliver([{ user_id: calendar.profileId, kind: "crm_booking", title: `${name} booked: ${calendar.title}`, body: `${when} · ${phone}` }]).catch(() => null);
  return done(undefined, { start: String(start) });
}

// A comment on a call: the studio manager's feedback, or the caller's answer to it. Each tells
// the other side.
export async function commentOnCall(_: ActionResult, formData: FormData): Promise<ActionResult> {
  const { viewer, db } = await crmViewer();
  const callId = text(formData, "callId");
  const body = text(formData, "body").slice(0, 2000);
  if (!UUID.test(callId)) return fail("That call can't be found.");
  if (!body) return fail("Write your comment first.");
  const { data: call } = await db.from("lead_calls").select("id, seller_id, leads(first_name, last_name)").eq("id", callId).maybeSingle();
  // The manager comments on any call; a seller only on their own.
  if (!call || (viewer.role !== "admin" && call.seller_id !== viewer.id)) return fail("That call can't be found.");
  const { error } = await db.from("lead_call_comments").insert({ call_id: call.id, author_id: viewer.id, body });
  if (error) return fail("Couldn't save your comment.");

  const { data: thread } = await db.from("lead_call_comments").select("author_id").eq("call_id", call.id);
  const tell = new Set<string>([call.seller_id, ...(thread ?? []).map((c) => c.author_id)].filter((id): id is string => !!id && id !== viewer.id));
  const contact = call.leads ? fullName(call.leads) : "a contact";
  await deliver([...tell].map((user_id) => ({ user_id, kind: "crm_comment", title: `${(viewer.fullName ?? viewer.email).split(/\s+/)[0]} commented on the call with ${contact}`, body: body.slice(0, 140) }))).catch(() => null);
  refresh();
  return done();
}


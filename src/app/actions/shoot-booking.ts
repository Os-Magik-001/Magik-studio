"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { requireRole } from "@/lib/auth";
import { done, fail, optionalText, text, type ActionResult } from "@/lib/action-result";
import { getBrand } from "@/lib/brand-server";
import { validZone } from "@/lib/crm/slots";
import { DAYS, minutesOf, type Hours } from "@/lib/crm/types";
import { schedulePush } from "@/lib/google-calendar";
import { getT } from "@/lib/i18n-server";
import { deliver } from "@/lib/notify";
import { readPreferences } from "@/lib/preferences";
import { agencyDb } from "@/lib/supabase/agency";
import type { Db } from "@/lib/supabase/admin";
import { DAYS_AHEAD, NOTICE_HOURS, SHOOT_LENGTHS, bookingNotice, bookingOpen, canCancel, isFreeShoot, whenText } from "@/lib/shoots/booking";
import { clientBooking, crewBusy, shootCalendar } from "@/lib/shoots/booking-data";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DAY = 86_400_000;
const HOUR = 3_600_000;

// The videographer's hours open to clients: how long a shoot is, the days and hours, how much
// notice, how far ahead, and whether clients can book them at all.
export async function saveShootCalendar(_: ActionResult, formData: FormData): Promise<ActionResult> {
  const viewer = await requireRole("videographer");
  const t = await getT();
  const minutes = Number(text(formData, "minutes"));
  if (!(SHOOT_LENGTHS as readonly number[]).includes(minutes)) return fail(t("Pick how long a shoot is.", "Choisissez la durée d'un tournage."));
  const timezone = text(formData, "timezone");
  if (!validZone(timezone)) return fail(t("Your time zone couldn't be read. Reload the page and try again.", "Impossible de lire votre fuseau horaire. Rechargez la page et réessayez."));
  const hours: Hours = {};
  for (const day of DAYS) {
    if (text(formData, `${day}On`) !== "1") continue;
    const from = minutesOf(text(formData, `${day}From`));
    const to = minutesOf(text(formData, `${day}To`));
    if (!Number.isFinite(from) || !Number.isFinite(to) || to - from < minutes)
      return fail(t("On each day you film, the hours must fit at least one shoot.", "Pour chaque jour de tournage, les heures doivent contenir au moins un tournage."));
    hours[day] = [from, to];
  }
  const active = text(formData, "active") === "1";
  if (active && !Object.keys(hours).length) return fail(t("Tick at least one day so clients can book you.", "Cochez au moins un jour pour que les clients puissent vous réserver."));
  const notice = Number(text(formData, "notice"));
  const ahead = Number(text(formData, "ahead"));
  const { error } = await (await agencyDb()).from("shoot_calendars").upsert(
    {
      profile_id: viewer.id,
      minutes,
      hours,
      timezone,
      notice_hours: (NOTICE_HOURS as readonly number[]).includes(notice) ? notice : 48,
      days_ahead: (DAYS_AHEAD as readonly number[]).includes(ahead) ? ahead : 30,
      active,
    },
    { onConflict: "profile_id" },
  );
  if (error) return fail(t("Couldn't save your hours.", "Impossible d'enregistrer vos disponibilités."));
  refresh();
  return done(active ? t("Saved. Clients can book you.", "Enregistré. Les clients peuvent vous réserver.") : t("Saved. Clients can't book you for now.", "Enregistré. Les clients ne peuvent pas vous réserver pour l'instant."));
}

// The people told about a booking: the videographer and the studio managers, each in their
// own language.
async function tell(db: Db, videographerId: string, kind: "booked" | "cancelled", facts: { clientId: string; client: string; start: number; timezone: string; videos: { id: string; title: string }[]; location?: string | null; note?: string | null }) {
  const [{ data: admins }, { data: crew }] = await Promise.all([
    db.from("profiles").select("id, preferences").eq("role", "admin"),
    db.from("profiles").select("id, preferences").eq("id", videographerId),
  ]);
  const people = new Map([...(admins ?? []), ...(crew ?? [])].map((p) => [p.id, p]));
  await deliver(
    [...people.values()].map((p) => {
      const fr = (readPreferences(p.preferences).lang ?? "fr") === "fr";
      const say = bookingNotice(kind, fr, { client: facts.client, when: whenText(facts.start, facts.timezone, fr), titles: facts.videos.map((v) => v.title), location: facts.location, note: facts.note });
      return {
        user_id: p.id,
        client_id: facts.clientId,
        video_id: facts.videos.length === 1 ? facts.videos[0].id : null,
        kind: kind === "booked" ? "shoot_booked" : "shoot_cancelled",
        title: say.title,
        body: say.body,
      };
    }),
  ).catch((e) => console.error("[shoot booking] notify", e));
}

// A client picks a free time with a videographer for the videos waiting to be filmed. The time
// is checked again here; the shoot is planned for each video, the videographer takes the videos
// that had nobody, and the videographer and the studio managers are told.
export async function bookShoot(_: ActionResult, formData: FormData): Promise<ActionResult> {
  const viewer = await requireRole("client");
  const t = await getT();
  if (!viewer.clientId || !bookingOpen(await getBrand())) return fail(t("Booking a shoot isn't open. Ask the studio.", "La réservation de tournage n'est pas ouverte. Demandez au studio."));
  const crewId = text(formData, "crew");
  const start = Number(text(formData, "start"));
  const ids = [...new Set(formData.getAll("video").map(String))].filter((id) => UUID.test(id));
  const location = text(formData, "location").slice(0, 300);
  const note = optionalText(formData, "note")?.slice(0, 1000) ?? null;
  if (!ids.length) return fail(t("Pick the videos to film.", "Choisissez les vidéos à filmer."));
  if (!location) return fail(t("Add the address of the shoot.", "Ajoutez l'adresse du tournage."));

  const db = await agencyDb();
  const now = Date.now();
  const booking = await clientBooking(db, viewer.clientId, now);
  const member = booking.crew.find((c) => c.id === crewId);
  if (!member) return fail(t("This videographer can't be booked right now. Reload the page.", "Ce vidéaste ne peut pas être réservé en ce moment. Rechargez la page."));
  const videos = member.videos.filter((v) => ids.includes(v.id));
  if (videos.length !== ids.length) return fail(t("One of these videos already has its shoot. Reload the page.", "Une de ces vidéos a déjà son tournage. Rechargez la page."));

  const { calendar } = member;
  const busy = await crewBusy(db, member.id, now, now + (calendar.daysAhead + 2) * DAY);
  if (!isFreeShoot(start, calendar, busy, now)) return fail(t("That time was just taken. Pick another one.", "Cette heure vient d'être prise. Choisissez-en une autre."));

  const startsAt = new Date(start).toISOString();
  const endsAt = new Date(start + calendar.minutes * 60_000).toISOString();
  // The videographer takes the videos that had nobody.
  const unassigned = videos.filter((v) => !v.videographerId).map((v) => v.id);
  if (unassigned.length) await db.from("videos").update({ videographer_id: member.id }).in("id", unassigned).is("videographer_id", null);
  const { data: made, error } = await db
    .from("shoots")
    .insert(videos.map((v) => ({ video_id: v.id, starts_at: startsAt, ends_at: endsAt, location, client_note: note, booked_by: viewer.id })))
    .select("id, created_at");
  const undo = async () => {
    if (made?.length) await db.from("shoots").delete().in("id", made.map((m) => m.id));
    if (unassigned.length) await db.from("videos").update({ videographer_id: null }).in("id", unassigned).eq("videographer_id", member.id);
  };
  if (error || !made?.length) {
    await undo();
    return fail(t("Couldn't book that time. Try again.", "Impossible de réserver cette heure. Réessayez."));
  }

  // Two clients on the same time at the same moment: the first one keeps it.
  const mine = new Set(made.map((m) => m.id));
  const first = made.map((m) => m.created_at).sort()[0];
  const { data: near } = await db
    .from("shoots")
    .select("id, starts_at, ends_at, created_at, videos!inner(videographer_id)")
    .eq("videos.videographer_id", member.id)
    .lt("starts_at", endsAt)
    .gte("starts_at", new Date(start - 12 * HOUR).toISOString());
  const clash = (near ?? []).some((s) => !mine.has(s.id) && (s.ends_at ? Date.parse(s.ends_at) : Date.parse(s.starts_at) + 2 * HOUR) > start && s.created_at <= first);
  if (clash) {
    await undo();
    return fail(t("That time was just taken. Pick another one.", "Cette heure vient d'être prise. Choisissez-en une autre."));
  }

  await tell(db, member.id, "booked", { clientId: viewer.clientId, client: booking.client, start, timezone: calendar.timezone, videos, location, note });
  // The shoot goes into the Google Calendar of everyone who connected theirs.
  schedulePush(viewer.agencyId);
  redirect(`/pipeline/book?booked=${start}`);
}

// A client calls off a shoot they booked, while there is still the videographer's notice. Every
// video booked at that time goes; the videographer and the studio managers are told.
export async function cancelShootBooking(_: ActionResult, formData: FormData): Promise<ActionResult> {
  const viewer = await requireRole("client");
  const t = await getT();
  const shootId = text(formData, "shootId");
  if (!viewer.clientId || !UUID.test(shootId)) return fail(t("That shoot can't be found.", "Ce tournage est introuvable."));
  const db = await agencyDb();
  const { data: shoot } = await db.from("shoots").select("id, starts_at, booked_by, videos!inner(client_id, videographer_id)").eq("id", shootId).eq("videos.client_id", viewer.clientId).maybeSingle();
  if (!shoot?.booked_by) return fail(t("That shoot can't be found.", "Ce tournage est introuvable."));
  const videographerId = shoot.videos?.videographer_id ?? null;
  const calendar = videographerId ? await shootCalendar(db, videographerId) : null;
  const start = Date.parse(shoot.starts_at);
  if (!canCancel(start, calendar?.noticeHours ?? 24, Date.now())) return fail(t("It's too close to the shoot to cancel here. Contact the studio.", "Le tournage est trop proche pour l'annuler ici. Contactez le studio."));

  const { data: group } = await db
    .from("shoots")
    .select("id, videos!inner(id, title, client_id, videographer_id)")
    .eq("starts_at", shoot.starts_at)
    .eq("videos.client_id", viewer.clientId)
    .not("booked_by", "is", null);
  const together = (group ?? []).filter((s) => (s.videos?.videographer_id ?? null) === videographerId);
  const { error } = await db.from("shoots").delete().in("id", together.map((s) => s.id));
  if (error) return fail(t("Couldn't cancel the shoot. Try again.", "Impossible d'annuler le tournage. Réessayez."));

  if (videographerId) {
    const { data: client } = await db.from("clients").select("name").eq("id", viewer.clientId).maybeSingle();
    await tell(db, videographerId, "cancelled", {
      clientId: viewer.clientId,
      client: client?.name ?? "",
      start,
      timezone: calendar?.timezone ?? "America/Toronto",
      videos: together.flatMap((s) => (s.videos ? [{ id: s.videos.id, title: s.videos.title }] : [])),
    });
  }
  schedulePush(viewer.agencyId);
  redirect("/pipeline/book?cancelled=1");
}

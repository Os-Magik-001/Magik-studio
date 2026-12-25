import "server-only";
import { displayName } from "@/lib/auth";
import type { Db } from "@/lib/supabase/admin";
import { busyFor } from "@/lib/crm/data";
import type { Busy } from "@/lib/crm/slots";
import { readShootCalendar, type ShootCalendar } from "@/lib/shoots/booking";

// What the client's booking page and the server read: who can be booked, for which videos, and
// when they are taken. Read with the server's key, after the caller was checked.

const HOUR = 3_600_000;
const COLUMNS = "profile_id, minutes, hours, timezone, notice_hours, days_ahead, active";

export async function shootCalendar(db: Db, profileId: string): Promise<ShootCalendar | null> {
  const { data } = await db.from("shoot_calendars").select(COLUMNS).eq("profile_id", profileId).maybeSingle();
  return data ? readShootCalendar(data) : null;
}

// When a videographer is taken: the events of their calendar, and every shoot of their videos
// (a shoot with no end takes two hours).
export async function crewBusy(db: Db, profileId: string, from: number, to: number): Promise<Busy[]> {
  const [events, { data: shoots }] = await Promise.all([
    busyFor(db, profileId, from, to),
    db
      .from("shoots")
      .select("starts_at, ends_at, videos!inner(videographer_id)")
      .eq("videos.videographer_id", profileId)
      .lt("starts_at", new Date(to).toISOString())
      .gte("starts_at", new Date(from - 12 * HOUR).toISOString())
      .limit(2000),
  ]);
  const taken = (shoots ?? []).map((s) => {
    const start = Date.parse(s.starts_at);
    return { start, end: s.ends_at ? Date.parse(s.ends_at) : start + 2 * HOUR };
  });
  return [...events, ...taken];
}

export type BookableVideo = { id: string; title: string; videographerId: string | null };
export type CrewMember = { id: string; name: string; calendar: ShootCalendar; videos: BookableVideo[] };
export type BookedShoot = { id: string; start: string; end: string | null; location: string | null; note: string | null; titles: string[]; booked: boolean; videographer: string | null; noticeHours: number };

// What a client can book: the videos ready to be filmed (script approved, no shoot yet), and the
// videographers who opened their hours to clients, each with the videos they can film (theirs
// and the ones nobody has yet). When some of the videos already have their videographer, only
// those videographers are offered. Plus the client's shoots to come.
export async function clientBooking(db: Db, clientId: string, now = Date.now()) {
  const [{ data: videos }, { data: calendars }, { data: client }, { data: coming }] = await Promise.all([
    db.from("videos").select("id, title, status, videographer_id, shoots(id), scripts(status)").eq("client_id", clientId).eq("internal", false).in("status", ["script", "shoot"]).order("created_at"),
    db.from("shoot_calendars").select(COLUMNS).eq("active", true),
    db.from("clients").select("name, address").eq("id", clientId).maybeSingle(),
    db
      .from("shoots")
      .select("id, starts_at, ends_at, location, booked_by, client_note, videos!inner(title, client_id, videographer_id)")
      .eq("videos.client_id", clientId)
      .gte("starts_at", new Date(now).toISOString())
      .order("starts_at")
      .limit(200),
  ]);

  const unplanned = (videos ?? []).filter((v) => !v.shoots?.length);
  const ready = unplanned.filter((v) => v.status === "shoot" || v.scripts?.status === "approved");
  const bookable: BookableVideo[] = ready.map((v) => ({ id: v.id, title: v.title, videographerId: v.videographer_id }));
  const open = (calendars ?? []).map((c) => ({ id: c.profile_id, calendar: readShootCalendar(c) })).filter((c) => Object.keys(c.calendar.hours).length > 0);
  const ids = [...new Set([...open.map((c) => c.id), ...(coming ?? []).flatMap((s) => (s.videos?.videographer_id ? [s.videos.videographer_id] : []))])];
  const { data: people } = ids.length ? await db.from("profiles").select("id, full_name, email, role, paused_at").in("id", ids) : { data: [] };
  const names = new Map((people ?? []).map((p) => [p.id, displayName(p)]));
  const available = new Set((people ?? []).filter((p) => p.role === "videographer" && !p.paused_at).map((p) => p.id));

  let crew: CrewMember[] = open
    .filter((c) => available.has(c.id))
    .map((c) => ({ id: c.id, name: names.get(c.id) ?? "", calendar: c.calendar, videos: bookable.filter((v) => !v.videographerId || v.videographerId === c.id) }))
    .filter((c) => c.videos.length > 0);
  const assigned = new Set(bookable.flatMap((v) => (v.videographerId ? [v.videographerId] : [])));
  if (crew.some((c) => assigned.has(c.id))) crew = crew.filter((c) => assigned.has(c.id));
  crew.sort((a, b) => a.name.localeCompare(b.name));

  // Shoots booked together (same time, same videographer) show as one.
  const notice = new Map(open.map((c) => [c.id, c.calendar.noticeHours]));
  const groups = new Map<string, BookedShoot>();
  for (const s of coming ?? []) {
    const who = s.videos?.videographer_id ?? null;
    const key = `${s.starts_at}|${who}|${s.booked_by ? 1 : 0}`;
    const group = groups.get(key);
    if (group) group.titles.push(s.videos?.title ?? "");
    else
      groups.set(key, {
        id: s.id,
        start: s.starts_at,
        end: s.ends_at,
        location: s.location,
        note: s.client_note,
        titles: [s.videos?.title ?? ""],
        booked: !!s.booked_by,
        videographer: who ? (names.get(who) ?? null) : null,
        noticeHours: (who ? notice.get(who) : undefined) ?? 24,
      });
  }

  return {
    client: client?.name ?? "",
    // One line, for the address field.
    address: client?.address?.replace(/\s*\n\s*/g, ", ").replace(/[ \t]{2,}/g, " ").trim() || null,
    waiting: bookable.length,
    // Scripts the client still has to approve before those videos can be filmed.
    toApprove: unplanned.filter((v) => !ready.includes(v) && v.scripts?.status === "client_review").length,
    crew,
    upcoming: [...groups.values()],
  };
}

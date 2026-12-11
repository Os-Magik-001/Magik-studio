import "server-only";
import { displayName, requireRole, type Viewer } from "@/lib/auth";
import { requireApp } from "@/lib/brand-server";
import { agencyDb } from "@/lib/supabase/agency";
import type { Db } from "@/lib/supabase/admin";
import type { Busy } from "./slots";
import { readHours, type BookingCalendar } from "./types";

// What the CRM reads. It is the studio manager's and the sellers': every page and action goes
// through crmViewer() first, then reads with the server's client, kept to the studio.

export async function crmViewer(): Promise<{ viewer: Viewer; db: Db }> {
  await requireApp("crm");
  const viewer = await requireRole("admin", "seller");
  return { viewer, db: await agencyDb() };
}

export type Contact = {
  id: string;
  firstName: string;
  lastName: string | null;
  business: string;
  email: string | null;
  phone: string | null;
  status: string;
  ownerId: string | null;
  followUpAt: string | null;
  valueCents: number | null;
  lastContactAt: string | null;
  source: string | null;
  notes: string | null;
  clientId: string | null;
  createdAt: string;
  // It came in through the quiz: its answers and score are on its page in Sales.
  fromQuiz: boolean;
  tier: string;
};

const PICK = "id, first_name, last_name, business, email, phone, status, owner_id, follow_up_at, value_cents, last_contact_at, source, notes, client_id, created_at, answers, tier";
type Row = { id: string; first_name: string; last_name: string | null; business: string; email: string | null; phone: string | null; status: string; owner_id: string | null; follow_up_at: string | null; value_cents: number | null; last_contact_at: string | null; source: string | null; notes: string | null; client_id: string | null; created_at: string; answers: unknown; tier: string };

const toContact = (r: Row): Contact => ({
  id: r.id,
  firstName: r.first_name,
  lastName: r.last_name,
  business: r.business,
  email: r.email,
  phone: r.phone,
  status: r.status,
  ownerId: r.owner_id,
  followUpAt: r.follow_up_at,
  valueCents: r.value_cents,
  lastContactAt: r.last_contact_at,
  source: r.source,
  notes: r.notes,
  clientId: r.client_id,
  createdAt: r.created_at,
  fromQuiz: !!r.answers && typeof r.answers === "object" && Object.keys(r.answers as object).length > 0,
  tier: r.tier,
});

export async function listContacts(db: Db): Promise<Contact[]> {
  const { data } = await db.from("leads").select(PICK).order("created_at", { ascending: false }).limit(2000);
  return (data ?? []).map((r) => toContact(r as Row));
}

export async function contactById(db: Db, id: string): Promise<Contact | null> {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) return null;
  const { data } = await db.from("leads").select(PICK).eq("id", id).maybeSingle();
  return data ? toContact(data as Row) : null;
}

export type Seller = { id: string; name: string; role: string };

// The people who sell: the studio's managers and its sellers.
export async function sellers(db: Db): Promise<Seller[]> {
  const { data } = await db.from("profiles").select("id, full_name, email, role").in("role", ["admin", "seller"]).is("paused_at", null).order("full_name");
  return (data ?? []).map((p) => ({ id: p.id, name: displayName(p), role: p.role }));
}

export async function bookingCalendar(db: Db, by: { profileId: string } | { slug: string }): Promise<(BookingCalendar & { profileId: string }) | null> {
  const query = db.from("seller_calendars").select("profile_id, slug, title, minutes, hours, timezone, notice_hours, days_ahead, active");
  const { data } = await ("profileId" in by ? query.eq("profile_id", by.profileId) : query.eq("slug", by.slug)).maybeSingle();
  if (!data) return null;
  return { profileId: data.profile_id, slug: data.slug, title: data.title, minutes: data.minutes, hours: readHours(data.hours), timezone: data.timezone, noticeHours: data.notice_hours, daysAhead: data.days_ahead, active: data.active };
}

// When a seller is taken: the events they own or are invited to. An all-day event takes the
// whole day.
export async function busyFor(db: Db, profileId: string, from: number, to: number): Promise<Busy[]> {
  const { data: invited } = await db.from("calendar_attendees").select("event_id").eq("user_id", profileId);
  const ids = (invited ?? []).map((i) => i.event_id);
  let query = db.from("calendar_events").select("starts_at, ends_at").lt("starts_at", new Date(to).toISOString()).gte("ends_at", new Date(from).toISOString()).limit(2000);
  query = ids.length ? query.or(`owner_id.eq.${profileId},id.in.(${ids.join(",")})`) : query.eq("owner_id", profileId);
  const { data } = await query;
  return (data ?? []).map((e) => ({ start: Date.parse(e.starts_at), end: Math.max(Date.parse(e.ends_at), Date.parse(e.starts_at) + 60_000) }));
}

// A link-safe name: "Félix Beaudoin" -> "felix-beaudoin".
export const slugOf = (text: string) => text.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40);

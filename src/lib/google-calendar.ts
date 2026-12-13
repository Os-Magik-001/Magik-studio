import "server-only";
import { createHash } from "node:crypto";
import { after } from "next/server";
import { createPlatformClient } from "@/lib/supabase/admin";
import { scopedClient } from "@/lib/supabase/agency";
import { brandFrom } from "@/lib/brand";
import { readPreferences } from "@/lib/preferences";
import type { Viewer } from "@/lib/auth";
import type { CalEvent, EventColor, GoogleLink, GoogleProblem } from "@/lib/calendar";
import { feedEvents } from "@/lib/calendar-data";
import { appKeys, type GoogleApp } from "@/lib/analytics/apps";
import { googleAccess, googleExchange, type GoogleKeys } from "@/lib/analytics/google";
import { ProviderError, call, form, providerUrl } from "@/lib/analytics/http";
import { seal, unseal } from "@/lib/analytics/secrets";

// Google Calendar, both ways, for each person who connects it. The studio's calendar (their
// events, shoots, posting dates, deadlines) is copied into a calendar of its own in their Google
// account, named after the studio; their own Google events show in the Calendar app. It uses
// the studio's Google keys (the ones entered for Analytics) and comes back through the same
// address Google already knows (/api/connect/google/callback), so nothing more is registered.
//
// Two permissions only: make one calendar and manage its events (calendar.app.created), and see
// their events (calendar.events.readonly). Nothing else in their Google account is touched.

export const CALENDAR_SCOPES = ["https://www.googleapis.com/auth/calendar.app.created", "https://www.googleapis.com/auth/calendar.events.readonly"];

// What is copied: two weeks back, four months ahead.
const BACK = 14 * 86_400_000;
const AHEAD = 120 * 86_400_000;
// At most this many changes sent in one go; the rest follow on the next copy.
const MOST = 150;

export class CalendarProblem extends Error {
  code: GoogleProblem;
  constructor(code: GoogleProblem) {
    super(code);
    this.code = code;
  }
}

export function calendarAuthorizeUrl(app: GoogleApp, redirectUri: string, state: string, email?: string | null) {
  const query = new URLSearchParams({
    client_id: app.id,
    redirect_uri: redirectUri,
    response_type: "code",
    scope: ["openid", "email", ...CALENDAR_SCOPES].join(" "),
    // A refresh token, every time: the copy is kept up to date without the person there.
    access_type: "offline",
    prompt: "consent",
    state,
    ...(email ? { login_hint: email } : {}),
  });
  return providerUrl("accounts.google.com", `/o/oauth2/v2/auth?${query}`);
}

// ---------------------------------------------------------------- calls

// An hour-long key per person, kept while it lasts.
const keys = new Map<string, { token: string; until: number }>();

async function accessFor(userId: string, app: GoogleApp, refresh: GoogleKeys) {
  const hit = keys.get(userId);
  if (hit && hit.until > Date.now()) return hit.token;
  try {
    const token = await googleAccess(app, refresh);
    keys.set(userId, { token, until: Date.now() + 50 * 60_000 });
    return token;
  } catch (e) {
    throw new CalendarProblem(e instanceof ProviderError && e.expired ? "ended" : "busy");
  }
}

type Answer<T> = { status: number; body: T | null };

async function gcal<T>(access: string, method: string, path: string, body?: unknown): Promise<Answer<T>> {
  let res: { ok: boolean; status: number; body: unknown };
  try {
    res = await call<unknown>(providerUrl("www.googleapis.com", `/calendar/v3${path}`), {
      method,
      headers: { authorization: `Bearer ${access}`, ...(body ? { "content-type": "application/json" } : {}) },
      body: body ? JSON.stringify(body) : undefined,
      timeout: 15_000,
    });
  } catch {
    throw new CalendarProblem("busy");
  }
  if (res.ok || res.status === 404 || res.status === 410) return { status: res.status, body: res.ok ? (res.body as T) : null };
  const said = JSON.stringify(res.body ?? "").slice(0, 400);
  console.error("[calendar] google", method, path.split("?")[0].replace(/[^/]{20,}/g, "…"), res.status, said);
  if (res.status === 401) throw new CalendarProblem("ended");
  if (res.status === 403 && /SERVICE_DISABLED|accessNotConfigured/.test(said)) throw new CalendarProblem("api-off");
  if (res.status === 403 && /insufficient|SCOPE/i.test(said)) throw new CalendarProblem("scopes");
  if (res.status === 429 || res.status >= 500 || /rateLimitExceeded|quotaExceeded/.test(said)) throw new CalendarProblem("busy");
  throw new CalendarProblem("failed");
}

const enc = encodeURIComponent;

async function makeCalendar(access: string, name: string) {
  const made = await gcal<{ id?: string }>(access, "POST", "/calendars", {
    summary: name,
    description: `${name}: your events, shoots, posting dates and deadlines. Kept up to date by ${name}.`,
    timeZone: "America/Toronto",
  });
  if (!made.body?.id) throw new CalendarProblem("failed");
  return made.body.id;
}

// ---------------------------------------------------------------- connecting

// Trades Google's one-time code for lasting access, makes (or finds again) the studio's calendar
// in their account, and saves the link. A Google account switched for another starts fresh.
export async function connectCalendar(agencyId: string, userId: string, app: GoogleApp, code: string, redirectUri: string, name: string) {
  let signed: Awaited<ReturnType<typeof googleExchange>>;
  try {
    signed = await googleExchange(app, code, redirectUri);
  } catch {
    throw new CalendarProblem("failed");
  }
  if (!CALENDAR_SCOPES.every((s) => signed.scopes.includes(s))) throw new CalendarProblem("scopes");
  const db = scopedClient(agencyId);
  const { data: before } = await db.from("calendar_google").select("google_sub, calendar_id").eq("user_id", userId).maybeSingle();
  keys.set(userId, { token: signed.access, until: Date.now() + 50 * 60_000 });
  let calendarId = before?.google_sub === signed.externalId ? before.calendar_id : null;
  if (calendarId && (await gcal(signed.access, "GET", `/calendars/${enc(calendarId)}`)).status !== 200) calendarId = null;
  const fresh = !calendarId;
  if (!calendarId) calendarId = await makeCalendar(signed.access, name);
  if (before && fresh) await db.from("calendar_google_items").delete().eq("user_id", userId);
  const row = { google_sub: signed.externalId, email: signed.label, secrets: seal(signed.keys), scopes: signed.scopes, calendar_id: calendarId, error: null };
  const { error } = before ? await db.from("calendar_google").update(row).eq("user_id", userId) : await db.from("calendar_google").insert({ ...row, user_id: userId });
  if (error) throw new Error(error.message);
}

// Takes the studio's calendar out of their Google account and forgets the access.
export async function disconnectCalendar(agencyId: string, userId: string) {
  const db = scopedClient(agencyId);
  const { data: row } = await db.from("calendar_google").select("secrets, calendar_id").eq("user_id", userId).maybeSingle();
  if (!row) return;
  const app = (await appKeys(agencyId)).google;
  const refresh = unseal<GoogleKeys>(row.secrets);
  if (app && refresh) {
    try {
      const access = await accessFor(userId, app, refresh);
      if (row.calendar_id) await gcal(access, "DELETE", `/calendars/${enc(row.calendar_id)}`);
    } catch {}
    await call(providerUrl("oauth2.googleapis.com", "/revoke"), { ...form({ token: refresh.refresh }), timeout: 10_000 }).catch(() => null);
  }
  keys.delete(userId);
  await db.from("calendar_google").delete().eq("user_id", userId);
}

export async function googleLink(viewer: Viewer): Promise<GoogleLink> {
  const db = scopedClient(viewer.agencyId);
  const [{ data: row }, app] = await Promise.all([
    db.from("calendar_google").select("email, show_google, synced_at, error").eq("user_id", viewer.id).maybeSingle(),
    appKeys(viewer.agencyId).then((k) => k.google),
  ]);
  return {
    ready: !!app,
    connected: !!row,
    email: row?.email ?? null,
    showGoogle: row?.show_google ?? true,
    syncedAt: row?.synced_at ?? null,
    problem: (row?.error as GoogleProblem | null) ?? null,
  };
}

// ---------------------------------------------------------------- their Google events, here

type GoogleEvent = {
  id: string;
  status?: string;
  summary?: string;
  description?: string;
  location?: string;
  htmlLink?: string;
  start?: { date?: string; dateTime?: string };
  end?: { date?: string; dateTime?: string };
};

const instant = (t: { date?: string; dateTime?: string } | undefined) => (t?.dateTime ? new Date(t.dateTime).toISOString() : t?.date ? `${t.date}T00:00:00.000Z` : null);

// The person's own Google events between two instants, as the Calendar app shows them. Never
// in the way: when Google can't answer, the app shows its own events alone.
export async function googleEvents(viewer: Viewer, from: string, to: string): Promise<CalEvent[]> {
  const db = scopedClient(viewer.agencyId);
  const { data: row } = await db.from("calendar_google").select("secrets, show_google, synced_at").eq("user_id", viewer.id).maybeSingle();
  if (!row) return [];
  // A copy more than a quarter of an hour old is brought up to date while the person looks.
  if (!row.synced_at || Date.parse(row.synced_at) < Date.now() - 15 * 60_000) schedulePush(viewer.agencyId, [viewer.id]);
  if (!row.show_google) return [];
  const app = (await appKeys(viewer.agencyId)).google;
  const refresh = unseal<GoogleKeys>(row.secrets);
  if (!app || !refresh) return [];
  try {
    const access = await accessFor(viewer.id, app, refresh);
    const query = new URLSearchParams({ timeMin: from, timeMax: to, singleEvents: "true", orderBy: "startTime", maxResults: "250" });
    const got = await gcal<{ items?: GoogleEvent[] }>(access, "GET", `/calendars/primary/events?${query}`);
    return (got.body?.items ?? []).flatMap((g): CalEvent[] => {
      const start = instant(g.start);
      const end = instant(g.end) ?? start;
      if (g.status === "cancelled" || !start || !end) return [];
      return [
        {
          id: `g:${g.id}`,
          source: "google",
          title: g.summary?.trim() || (viewer.preferences.lang === "fr" ? "(Sans titre)" : "(No title)"),
          start,
          end,
          allDay: !!g.start?.date,
          color: "green",
          location: g.location ?? null,
          description: g.description ? plain(g.description).slice(0, 600) : null,
          href: g.htmlLink && /^https:\/\/(www\.)?google\.com\/calendar\//.test(g.htmlLink) ? g.htmlLink : null,
          external: true,
          editable: false,
          owner: null,
          attendees: [],
          client: null,
          videoId: null,
        },
      ];
    });
  } catch (e) {
    if (e instanceof CalendarProblem) await db.from("calendar_google").update({ error: e.code }).eq("user_id", viewer.id);
    return [];
  }
}

// Google keeps some descriptions as HTML.
const plain = (s: string) =>
  s
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .trim();

// ---------------------------------------------------------------- the studio's events, there

// Google's event colours closest to the app's.
const COLOR_ID: Record<EventColor, string> = { gold: "5", blue: "9", green: "10", red: "11", purple: "3", orange: "6", pink: "4", graphite: "8" };

function asGoogle(e: CalEvent, origin: string, name: string) {
  const link = e.href ? `${origin}${e.href}` : null;
  return {
    summary: e.title,
    location: e.location ?? "",
    description: [e.client?.name, e.description, link].filter(Boolean).join("\n\n"),
    start: e.allDay ? { date: e.start.slice(0, 10) } : { dateTime: e.start },
    end: e.allDay ? { date: e.end.slice(0, 10) } : { dateTime: e.end },
    colorId: COLOR_ID[e.color],
    // Deadlines and posting days don't make the person look busy.
    transparency: e.allDay ? "transparent" : "opaque",
    ...(link ? { source: { title: name, url: link } } : {}),
    extendedProperties: { private: { studioItem: e.id } },
  };
}

type Studio = { origin: string; name: string };

async function studioOf(agencyId: string): Promise<Studio | null> {
  const { data } = await createPlatformClient().from("agencies").select("slug, name, brand, domains").eq("id", agencyId).maybeSingle();
  if (!data) return null;
  const host = (data.domains ?? [])[0];
  const origin = host ? `${/^(localhost|127\.)/.test(host) ? "http" : "https"}://${host}` : (process.env.CONNECT_ORIGIN ?? "");
  return { origin, name: brandFrom(data).product };
}

// Brings one person's copy up to date: what's new is added, what changed is sent again, what
// went away is removed. Only the events of the studio's calendar are touched.
export async function pushToGoogle(agencyId: string, userId: string, studio?: Studio): Promise<GoogleProblem | null> {
  const db = scopedClient(agencyId);
  const { data: row } = await db.from("calendar_google").select("secrets, calendar_id").eq("user_id", userId).maybeSingle();
  if (!row?.calendar_id) return null;
  const fail = async (code: GoogleProblem) => {
    await db.from("calendar_google").update({ error: code }).eq("user_id", userId);
    return code;
  };
  const app = (await appKeys(agencyId)).google;
  if (!app) return fail("keys");
  const refresh = unseal<GoogleKeys>(row.secrets);
  if (!refresh) return fail("ended");
  const where = studio ?? (await studioOf(agencyId));
  if (!where) return null;
  let calendar = `/calendars/${enc(row.calendar_id)}/events`;
  try {
    const access = await accessFor(userId, app, refresh);
    // The calendar is still there (and Google answers at all). Deleted in Google: a new one.
    if ((await gcal(access, "GET", `/calendars/${enc(row.calendar_id)}`)).status !== 200) {
      const id = await makeCalendar(access, where.name);
      await db.from("calendar_google_items").delete().eq("user_id", userId);
      await db.from("calendar_google").update({ calendar_id: id }).eq("user_id", userId);
      calendar = `/calendars/${enc(id)}/events`;
    }
    const now = Date.now();
    const from = new Date(now - BACK).toISOString();
    const to = new Date(now + AHEAD).toISOString();
    const { data: person } = await db.from("profiles").select("preferences").eq("id", userId).maybeSingle();
    const lang = readPreferences(person?.preferences).lang ?? "fr";
    const [wanted, { data: sent }] = await Promise.all([
      feedEvents(userId, from, to, { agencyId, lang }),
      db.from("calendar_google_items").select("item, google_id, digest, starts_at").eq("user_id", userId),
    ]);
    const known = new Map((sent ?? []).map((s) => [s.item, s]));
    const keep = new Set(wanted.map((e) => e.id));
    let budget = MOST;

    for (const e of wanted) {
      if (budget <= 0) break;
      const body = asGoogle(e, where.origin, where.name);
      const digest = createHash("sha1").update(JSON.stringify(body)).digest("base64url");
      const had = known.get(e.id);
      if (had?.digest === digest) continue;
      budget--;
      if (had) {
        const changed = await gcal(access, "PATCH", `${calendar}/${enc(had.google_id)}`, body);
        if (changed.status === 200) {
          await db.from("calendar_google_items").update({ digest, starts_at: e.start }).eq("user_id", userId).eq("item", e.id);
          continue;
        }
        // Deleted in Google: added again below.
        await db.from("calendar_google_items").delete().eq("user_id", userId).eq("item", e.id);
      }
      const made = await gcal<{ id?: string }>(access, "POST", calendar, body);
      if (made.status === 404) {
        // The calendar itself was deleted in Google: a new one, filled on the next copy.
        const id = await makeCalendar(access, where.name);
        await db.from("calendar_google_items").delete().eq("user_id", userId);
        await db.from("calendar_google").update({ calendar_id: id }).eq("user_id", userId);
        schedulePush(agencyId, [userId]);
        return null;
      }
      if (!made.body?.id) continue;
      const { error } = await db.from("calendar_google_items").insert({ user_id: userId, item: e.id, google_id: made.body.id, digest, starts_at: e.start });
      // Another copy running at the same moment sent it first: this one goes.
      if (error) await gcal(access, "DELETE", `${calendar}/${enc(made.body.id)}`);
    }

    // Gone from the studio's calendar (only within the weeks copied: older ones stay as they were).
    for (const s of sent ?? []) {
      if (budget <= 0) break;
      const at = Date.parse(s.starts_at);
      if (keep.has(s.item) || at < now - BACK || at > now + AHEAD) continue;
      budget--;
      await gcal(access, "DELETE", `${calendar}/${enc(s.google_id)}`);
      await db.from("calendar_google_items").delete().eq("user_id", userId).eq("item", s.item);
    }
    await db.from("calendar_google").update({ synced_at: new Date().toISOString(), error: null }).eq("user_id", userId);
    if (budget <= 0) schedulePush(agencyId, [userId]);
    return null;
  } catch (e) {
    if (e instanceof CalendarProblem) return fail(e.code);
    console.error("[calendar] copy", e);
    return fail("failed");
  }
}

// Copies for everyone connected in a studio (or the people given), one after the other.
export async function pushAll(agencyId: string, userIds?: string[]) {
  let q = scopedClient(agencyId).from("calendar_google").select("user_id").not("calendar_id", "is", null);
  if (userIds) q = q.in("user_id", userIds);
  const { data } = await q;
  if (!data?.length) return;
  const studio = await studioOf(agencyId);
  if (!studio) return;
  for (const { user_id } of data) await pushToGoogle(agencyId, user_id, studio);
}

// The same once the answer has gone out: after any change to the calendar.
const running = new Set<string>();
export function schedulePush(agencyId: string, userIds?: string[]) {
  const key = `${agencyId}:${userIds?.join(",") ?? "*"}`;
  if (running.has(key)) return;
  running.add(key);
  try {
    after(async () => {
      try {
        await pushAll(agencyId, userIds);
      } finally {
        running.delete(key);
      }
    });
  } catch {
    running.delete(key);
  }
}

// Every studio's copies, once a day (Vercel's timer).
export async function pushEveryone() {
  const { data } = await createPlatformClient().from("calendar_google").select("agency_id").not("calendar_id", "is", null);
  for (const agencyId of new Set((data ?? []).map((r) => r.agency_id))) await pushAll(agencyId);
}

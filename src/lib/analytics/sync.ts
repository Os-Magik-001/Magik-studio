import "server-only";
import { createPlatformClient, type Db } from "@/lib/supabase/admin";
import { scopedClient } from "@/lib/supabase/agency";
import type { Database, Json } from "@/lib/database.types";
import { appKeys, type AppKeys } from "./apps";
import { ProviderError, inBatches, readingNote } from "./http";
import { googleAccess, readSearch, readWebsite, readYouTube, type GoogleKeys } from "./google";
import { freshPictures, readFacebook, readInstagram, youngPosts, type MetaKeys } from "./meta";
import { keepPictures } from "./pictures";
import { langOf } from "@/lib/notify";
import { categoryOf, readPreferences } from "@/lib/preferences";
import { unseal } from "./secrets";
import { addDays, dayIn, today, validZone } from "./time";
import { HOURLY, type DayMetrics, type Kind, type PostMetrics, type Reading, type Standing } from "./types";

// Reading the numbers: for each page that is turned on, ask its provider, then store the days,
// the posts and the lists. Runs right after pages are chosen, when someone opens Analytics and
// the numbers are a few hours old, when someone presses Refresh, and once a day on its own
// (/api/analytics/sync).

type Account = Database["public"]["Tables"]["analytics_accounts"]["Row"];
type Connection = Database["public"]["Tables"]["analytics_connections"]["Row"];

// A reading that started this long ago and never finished is taken to have stopped.
const CLAIM_MS = 10 * 60_000;
// Numbers older than this are read again when someone opens the app.
export const STALE_MS = 6 * 3_600_000;
// The daily round takes pages not read for this long.
const DAILY_MS = 20 * 3_600_000;

const chunks = <T,>(items: T[], size: number) => Array.from({ length: Math.ceil(items.length / size) }, (_, i) => items.slice(i * size, i * size + size));

// Only one reading of a page at a time.
async function claim(db: Db, id: string) {
  const cutoff = new Date(Date.now() - CLAIM_MS).toISOString();
  const { data } = await db.from("analytics_accounts").update({ sync_started_at: new Date().toISOString() }).eq("id", id).or(`sync_started_at.is.null,sync_started_at.lt.${cutoff}`).select("id");
  return !!data?.length;
}

// A post's numbers are its total so far: noting them each day gives how it grew. Only while it is
// young (it barely moves after that): each reading of its first two days, then one entry a day.
const GROWS_DAYS = 90;
const HOUR_MS = 3_600_000;
function grown(before: Standing[], day: string, m: PostMetrics, postedAt: string): Standing[] {
  const v = m.views ?? m.reach;
  if (v === undefined) return before;
  const hours = Math.round(((Date.now() - Date.parse(postedAt)) / HOUR_MS) * 10) / 10;
  const early = hours >= 0 && hours < HOURLY;
  const now: Standing = { d: day, v, ...(m.reach !== undefined ? { r: m.reach } : {}), ...(m.interactions !== undefined ? { i: m.interactions } : {}), ...(early ? { h: hours } : {}) };
  // Two readings within the same half hour: the later one stays.
  const hourly = before.filter((s) => s.h !== undefined && !(early && hours - s.h < 0.5));
  const daily = before.filter((s) => s.h === undefined && s.d < day);
  return [...hourly, ...[...daily, ...(early ? [] : [now])].slice(-GROWS_DAYS), ...(early ? [now] : [])].sort((a, b) => a.d.localeCompare(b.d) || (a.h ?? HOURLY) - (b.h ?? HOURLY));
}

async function store(db: Db, account: Account, reading: Reading) {
  if (reading.days.length) {
    // A day's numbers arrive in parts (the followers today, yesterday's views tomorrow): merge
    // into what is stored instead of replacing it.
    const wanted = [...new Set(reading.days.map((d) => d.day))];
    const stored = new Map<string, DayMetrics>();
    for (const part of chunks(wanted, 200)) {
      const { data } = await db.from("analytics_days").select("day, metrics").eq("account_id", account.id).in("day", part);
      for (const row of data ?? []) stored.set(row.day, (row.metrics ?? {}) as DayMetrics);
    }
    const merged = new Map<string, DayMetrics>();
    for (const d of reading.days) merged.set(d.day, { ...(merged.get(d.day) ?? stored.get(d.day) ?? {}), ...d.metrics });
    for (const part of chunks([...merged], 200)) {
      const { error } = await db.from("analytics_days").upsert(part.map(([day, metrics]) => ({ account_id: account.id, day, metrics: metrics as Json })), { onConflict: "account_id,day" });
      if (error) throw new Error(`days: ${error.message}`);
    }
  }
  if (reading.posts.length) {
    const now = new Date().toISOString();
    const zone = validZone(account.timezone);
    const day = today(zone);
    const young = addDays(day, -GROWS_DAYS);
    for (const part of chunks(reading.posts, 100)) {
      const { data: known, error: unread } = await db.from("analytics_posts").select("external_id, history").eq("account_id", account.id).in("external_id", part.map((p) => p.externalId));
      if (unread) throw new Error(`posts: ${unread.message}`);
      const past = new Map((known ?? []).map((k) => [k.external_id, Array.isArray(k.history) ? (k.history as Standing[]) : []]));
      const { error } = await db.from("analytics_posts").upsert(
        part.map((p) => ({
          account_id: account.id,
          external_id: p.externalId,
          kind: p.kind,
          caption: p.caption?.slice(0, 2200) ?? null,
          url: p.url,
          thumbnail_url: p.thumbnail,
          posted_at: p.postedAt,
          seconds: p.seconds ?? null,
          metrics: p.metrics as Json,
          history: (p.history ?? (dayIn(p.postedAt, zone) >= young ? grown(past.get(p.externalId) ?? [], day, p.metrics, p.postedAt) : (past.get(p.externalId) ?? []))) as Json,
          updated_at: now,
        })),
        { onConflict: "account_id,external_id" },
      );
      if (error) throw new Error(`posts: ${error.message}`);
    }
  }
  const lists = Object.entries(reading.breakdowns);
  if (lists.length) {
    const now = new Date().toISOString();
    const { error } = await db.from("analytics_breakdowns").upsert(
      lists.map(([key, rows]) => ({ account_id: account.id, key, rows: rows as Json, updated_at: now })),
      { onConflict: "account_id,key" },
    );
    if (error) throw new Error(`lists: ${error.message}`);
  }
  const p = reading.profile ?? {};
  await db
    .from("analytics_accounts")
    .update({
      ...(p.name ? { name: p.name } : {}),
      ...(p.handle !== undefined ? { handle: p.handle } : {}),
      ...(p.url ? { url: p.url } : {}),
      ...(p.picture ? { picture_url: p.picture } : {}),
      ...(p.followers != null ? { followers: p.followers } : {}),
      // A website's days are its property's days.
      ...(p.timezone && account.kind === "website" ? { timezone: validZone(p.timezone) } : {}),
      synced_at: new Date().toISOString(),
      // The numbers that arrived are in; what Meta held back for want of a permission is said.
      sync_error: reading.warning ?? null,
      sync_started_at: null,
    })
    .eq("id", account.id);
}

// One Google access token per connection and round, and each studio's keys read once.
type Round = { access: Map<string, Promise<string>>; apps: Map<string, Promise<AppKeys>> };

async function read(account: Account, connection: Connection, round: Round): Promise<Reading> {
  // The long reading (three months back): the first one, and every one after a reading that
  // failed or came back with a warning, so the days it missed arrive once the cause is fixed.
  const firstTime = !account.synced_at || !!account.sync_error;
  const kind = account.kind as Kind;
  if (connection.provider === "google") {
    const keys = unseal<GoogleKeys>(connection.secrets);
    if (!keys?.refresh) throw new ProviderError("Google's access is missing. Connect Google again.", { expired: true });
    let apps = round.apps.get(account.agency_id);
    if (!apps) round.apps.set(account.agency_id, (apps = appKeys(account.agency_id)));
    const app = (await apps).google;
    if (!app) throw new ProviderError("The studio's Google keys are missing. Add them again in Analytics, Pages.");
    let access = round.access.get(connection.id);
    if (!access) round.access.set(connection.id, (access = googleAccess(app, keys)));
    const token = await access;
    if (kind === "website") return readWebsite(token, account.external_id, firstTime);
    if (kind === "search") return readSearch(token, account.external_id, firstTime);
    return readYouTube(token, account.external_id, firstTime);
  }
  const keys = unseal<MetaKeys>(connection.secrets);
  if (!keys?.user) throw new ProviderError("Meta's access is missing. Connect Instagram and Facebook again.", { expired: true });
  return kind === "instagram" ? readInstagram(keys, account, firstTime) : readFacebook(keys, account, firstTime);
}

async function syncOne(db: Db, account: Account, connection: Connection, round: Round) {
  if (!(await claim(db, account.id))) return false;
  try {
    const reading = await read(account, connection, round);
    await store(db, account, reading);
    if (connection.provider === "meta") {
      const again = async (ids: string[]) => {
        const keys = unseal<MetaKeys>(connection.secrets);
        return keys?.user ? freshPictures(keys, account, ids) : new Map<string, string>();
      };
      // The numbers are in: a picture that can't be copied now is tried at the next reading.
      await keepPictures(db, account, reading.profile?.picture ?? null, again).catch((e) => console.error("[analytics] pictures", account.id, e));
    }
    if (connection.status !== "active") await db.from("analytics_connections").update({ status: "active", error: null }).eq("id", connection.id);
    return true;
  } catch (e) {
    const known = e instanceof ProviderError;
    if (!known) console.error("[analytics] reading failed", account.kind, account.id, e);
    const message = known ? e.message : "Couldn't read this page's numbers. It will be tried again.";
    // A busy provider isn't a fault of the page: the earlier numbers stay, without a warning.
    await db
      .from("analytics_accounts")
      .update({ sync_started_at: null, ...(known && e.busy && account.synced_at ? {} : { sync_error: message }) })
      .eq("id", account.id);
    if (known && e.expired) {
      // Told once: the first page to find the sign-in ended turns it "expired".
      const { data: turned } = await db.from("analytics_connections").update({ status: "expired", error: message }).eq("id", connection.id).eq("status", "active").select("id");
      if (turned?.length) await tellEnded(db, connection, message);
    }
    return false;
  }
}

// A sign-in ended: the numbers stop until someone connects again, so say it where people look
// (the studio's managers, and the client's own people for a client's pages). Written with the
// agency's own client: the daily round runs outside any studio's address.
async function tellEnded(db: Db, connection: Connection, message: string) {
  const { data: people } = await db.from("profiles").select("id, role, client_id, preferences, paused_at").or(connection.client_id ? `role.eq.admin,client_id.eq.${connection.client_id}` : "role.eq.admin");
  const rows = (people ?? [])
    .filter((p) => !p.paused_at && !(readPreferences(p.preferences).muted ?? []).includes(categoryOf("account_analytics")))
    .map((p) => ({ user_id: p.id, client_id: connection.client_id, kind: "account_analytics", ...(langOf(p.preferences) === "fr" ? { title: "Statistiques : reconnectez vos pages", body: readingNote(message, "fr") } : { title: "Analytics: connect your pages again", body: message }) }));
  if (rows.length) await db.from("notifications").insert(rows);
}

async function syncAccounts(db: Db, accounts: Account[]) {
  if (!accounts.length) return 0;
  const { data: connections } = await db.from("analytics_connections").select("*").in("id", [...new Set(accounts.map((a) => a.connection_id))]);
  const byId = new Map((connections ?? []).map((c) => [c.id, c]));
  const round: Round = { access: new Map(), apps: new Map() };
  const done = await inBatches(accounts, 3, async (account) => {
    const connection = byId.get(account.connection_id);
    // A sign-in that has ended is left alone until the person connects again.
    return connection && connection.status === "active" ? syncOne(db, account, connection, round) : false;
  });
  return done.filter(Boolean).length;
}

// Reads the pages of one client (or of the studio) that are turned on. `olderThan`: only those
// whose numbers are at least that old (0 reads them all).
export async function syncScope(agencyId: string, clientId: string | null, olderThan = 0) {
  const db = scopedClient(agencyId);
  let query = db.from("analytics_accounts").select("*").eq("active", true);
  query = clientId ? query.eq("client_id", clientId) : query.is("client_id", null);
  const { data } = await query;
  const cutoff = Date.now() - olderThan;
  return syncAccounts(db, (data ?? []).filter((a) => !a.synced_at || Date.parse(a.synced_at) <= cutoff));
}

// Instagram posts out for less than two days, once an hour (/api/crm/leads, the studio's timer):
// their numbers so far are noted, for the curve of a post's first hours. A post not stored yet has
// its whole page read, which brings it in.
export async function followNewPosts() {
  const platform = createPlatformClient();
  const { data: accounts } = await platform.from("analytics_accounts").select("*").eq("active", true).eq("kind", "instagram").not("synced_at", "is", null).order("synced_at").limit(200);
  if (!accounts?.length) return;
  const { data: connections } = await platform.from("analytics_connections").select("*").in("id", [...new Set(accounts.map((a) => a.connection_id))]).eq("status", "active");
  const byId = new Map((connections ?? []).map((c) => [c.id, c]));
  const round: Round = { access: new Map(), apps: new Map() };
  await inBatches(accounts, 4, async (account) => {
    const connection = byId.get(account.connection_id);
    const keys = connection && unseal<MetaKeys>(connection.secrets);
    if (!connection || !keys?.user) return;
    const db = scopedClient(account.agency_id);
    const known = new Map<string, { id: string; metrics: PostMetrics; history: Standing[] }>();
    let unknown = false;
    try {
      const readings = await youngPosts(keys, account, async (young) => {
        const { data, error } = await db.from("analytics_posts").select("id, external_id, metrics, history").eq("account_id", account.id).in("external_id", young.map((p) => p.externalId));
        if (error) throw new Error(`posts: ${error.message}`);
        for (const p of data ?? []) known.set(p.external_id, { id: p.id, metrics: (p.metrics ?? {}) as PostMetrics, history: Array.isArray(p.history) ? (p.history as Standing[]) : [] });
        unknown = young.some((p) => !known.has(p.externalId));
        return unknown ? [] : young;
      });
      if (unknown) {
        if (Date.now() - Date.parse(account.synced_at!) > 0.8 * HOUR_MS) await syncOne(db, account, connection, round);
        return;
      }
      const day = today(validZone(account.timezone));
      for (const { post, metrics } of readings) {
        const was = known.get(post.externalId)!;
        await db.from("analytics_posts").update({ metrics: { ...was.metrics, ...metrics } as Json, history: grown(was.history, day, metrics, post.postedAt) as Json, updated_at: new Date().toISOString() }).eq("id", was.id);
      }
    } catch (e) {
      // The next hour tries again; the daily round says what is wrong with a page.
      if (!(e instanceof ProviderError)) console.error("[analytics] new posts", account.id, e);
    }
  });
}

// The daily round, every agency: the pages read longest ago first, until the time runs out.
// Returns whether pages are left for another round.
export async function syncDue(budgetMs: number) {
  const started = Date.now();
  const platform = createPlatformClient();
  // A page that fails keeps its old date: it isn't taken twice in one round.
  const tried: string[] = [];
  for (;;) {
    const cutoff = new Date(Date.now() - DAILY_MS).toISOString();
    let query = platform
      .from("analytics_accounts")
      .select("*")
      .eq("active", true)
      .or(`synced_at.is.null,synced_at.lt.${cutoff}`)
      .or(`sync_started_at.is.null,sync_started_at.lt.${new Date(Date.now() - CLAIM_MS).toISOString()}`);
    if (tried.length) query = query.not("id", "in", `(${tried.join(",")})`);
    const { data } = await query.order("synced_at", { ascending: true, nullsFirst: true }).limit(6);
    if (!data?.length) return false;
    tried.push(...data.map((a) => a.id));
    const byAgency = new Map<string, Account[]>();
    for (const a of data) byAgency.set(a.agency_id, [...(byAgency.get(a.agency_id) ?? []), a]);
    for (const [agencyId, accounts] of byAgency) await syncAccounts(scopedClient(agencyId), accounts);
    if (Date.now() - started > budgetMs) return true;
  }
}

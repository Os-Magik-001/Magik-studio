import "server-only";
import type { MetaApp } from "./apps";
import { ProviderError, call, form, num, providerUrl } from "./http";
import { countryName } from "./google";
import { addDays, dayIn, daysEnding, instantAt, partsIn, today, validZone } from "./time";
import { HOURLY, PERIODS, type AgeRow, type DayMetrics, type Found, type LabelRow, type OnlineRow, type PostKind, type PostMetrics, type ReadPost, type Reading } from "./types";

// Meta: one Facebook sign-in covers the Facebook Pages a person manages and the Instagram
// professional accounts linked to them. Every request here was checked against Meta's reference
// for Graph API v27.0 (December 2026): the names changed a lot in 2025 and 2026 (impressions
// became views, the fan and impression metrics of Pages were removed). It has still never met a
// real account, so nothing is taken for granted: a request Meta refuses is asked again in a
// leaner form, a number it refuses is left out, and neither fails the page.

export const VERSION = process.env.META_GRAPH_VERSION || "v27.0";
// pages_show_list: the list of Pages. pages_read_engagement and read_insights: a Page's numbers.
// pages_read_user_content: a Page's posts, and Meta asks for it with instagram_basic.
// instagram_basic and instagram_manage_insights: the Instagram account and its numbers.
// business_management: Pages and accounts that belong to a business portfolio.
// Also listed for people in the set-up guide (analytics/setup/guide.tsx): keep the two the same.
export const SCOPES = ["pages_show_list", "pages_read_engagement", "pages_read_user_content", "read_insights", "instagram_basic", "instagram_manage_insights", "business_management"];
// The CRM's own sign-in, for the leads of the studio's lead ads (src/lib/crm/meta-leads.ts): the
// permissions of Meta's "Capture & manage ad leads with Marketing API" use case. leads_retrieval
// and pages_manage_ads: the forms and their leads. ads_read and ads_management: which ad brought
// a lead, and what the ads cost (Meta's guide asks for ads_management for a lead's ad fields).
export const LEAD_SCOPES = ["leads_retrieval", "pages_manage_ads", "pages_show_list", "pages_read_engagement", "ads_read", "ads_management", "business_management"];
// The sign-in for posting trial reels (src/lib/trials): what Analytics asks for, and the right to
// publish. Apart from it, so Analytics goes on working for a studio whose Meta app doesn't have
// that permission yet.
export const PUBLISH = "instagram_content_publish";
export const canPublish = (scopes: string[] | null | undefined) => !!scopes?.includes(PUBLISH);
const PACIFIC = "America/Los_Angeles";
const DAY_S = 86_400;

// The person's own key (about 60 days) and one key per Page, which doesn't expire.
export type MetaKeys = { user: string; pages: Record<string, string> };

type Account = { external_id: string; timezone: string; details: unknown; followers: number | null };

// `scopes`: what to ask for, the Analytics app's by default.
export function metaAuthorizeUrl(app: MetaApp, redirectUri: string, state: string, scopes: string[] = SCOPES) {
  const query = new URLSearchParams({ client_id: app.id, redirect_uri: redirectUri, state, response_type: "code" });
  // An app set up with "Facebook Login for Business" can name its permissions in a configuration.
  if (app.config) query.set("config_id", app.config);
  else query.set("scope", scopes.join(","));
  return providerUrl("www.facebook.com", `/${VERSION}/dialog/oauth?${query}`);
}

// ---------------------------------------------------------------- what Meta refuses

type Refused = { message?: string; type?: string; code?: number; error_subcode?: number; is_transient?: boolean };
type MetaError = { error?: Refused };

// Meta's own words go to the server's log only, and never a key: Meta repeats a malformed one
// in its message.
export const words = (text: unknown) =>
  String(text ?? "")
    .replace(/\d{5,}\|[\w-]{10,}/g, "(…)")
    .replace(/[\w%-]{50,}/g, "(…)")
    .slice(0, 300);

// The sign-in itself has ended. Meta also answers 190 to a key of the wrong kind ("must be
// called with a Page Access Token"): that is a refusal, the sign-in is fine.
const ended = (e?: Refused) => e?.code === 102 || (e?.code === 190 && !/must be called with/i.test(e.message ?? ""));
// Too many calls: by the app (4), the person (17), a Page (32, 80001), an Instagram account
// (80002), and their relatives.
const limited = (e?: Refused) => [4, 17, 32, 341, 613].includes(e?.code ?? 0) || ((e?.code ?? 0) >= 80000 && (e?.code ?? 0) <= 80014);
// A permission is missing, or the person has no role on the page. 100 with subcode 33 is Meta's
// "this doesn't exist, or you may not see it".
const denied = (e?: Refused) => [3, 10, 190].includes(e?.code ?? 0) || ((e?.code ?? 0) >= 200 && (e?.code ?? 0) <= 299) || (e?.code === 100 && e.error_subcode === 33);
// Meta's passing troubles: 1 and 2 (1 is also "reduce the amount of data you're asking for"),
// anything it marks as transient, and an answer that isn't one.
const passing = (e: Refused | undefined, status: number) => e?.code === 1 || e?.code === 2 || !!e?.is_transient || (!e && status >= 500);
// Posts from before the account became a professional one never have numbers.
const BEFORE_PROFESSIONAL = 2108006;

export const NO_ACCESS = "Meta didn't give access to this. Connect again, accept every permission, and use an account that manages the page.";

function refusal(error: Refused | undefined, where: string, status = 0): ProviderError {
  console.error("[analytics] meta", where, error?.code ?? status, error?.error_subcode ?? "", words(error?.message));
  if (ended(error)) return new ProviderError("Meta's access ended (the password changed, access was removed, or it expired). Connect Instagram and Facebook again.", { expired: true, status: 401 });
  if (limited(error)) return new ProviderError("Meta asked us to slow down. The numbers will update later today.", { busy: true, status: 429 });
  if (denied(error)) return new ProviderError(NO_ACCESS, { status: 403 });
  if (passing(error, status)) return new ProviderError("Meta didn't answer. Try again in a few minutes.", { busy: true, status: 503 });
  return new ProviderError("Meta couldn't give these numbers.", { status: 400 });
}

export async function graph<T>(token: string, path: string, params: Record<string, string> = {}): Promise<T> {
  const res = await call<(T & MetaError) | null>(providerUrl("graph.facebook.com", `/${VERSION}/${path}?${new URLSearchParams({ ...params, access_token: token })}`));
  if (res.ok && res.body && !res.body.error) return res.body;
  throw refusal(res.body?.error, path.replace(/\d{6,}/g, "{id}"), res.status);
}

// Asks in turn until Meta answers: the full request first, then leaner ones, starting at `from`.
// A field or a size Meta refuses costs that field, not the page. An ended sign-in or a rate
// limit stops at once. Returns the answer and which request got it.
export async function ladder<A, T>(rungs: A[], ask: (rung: A) => Promise<T>, from = 0): Promise<[T, number]> {
  let last: unknown = new ProviderError("Meta couldn't give these numbers.", { status: 400 });
  for (let at = Math.min(from, rungs.length - 1); at < rungs.length; at++) {
    try {
      return [await ask(rungs[at]), at];
    } catch (e) {
      if (!(e instanceof ProviderError) || e.expired || e.status === 429) throw e;
      last = e;
    }
  }
  throw last;
}

// What Meta said for one read of a batch: its answer, or why there is none. Neither: it ran out
// of time, twice.
type Piece<T> = { body: T | null; refused?: Refused };

// What was asked, for the log: the path and the names, without ids.
const asked = (relative: string) => {
  const [path, rest = ""] = relative.split("?");
  const q = new URLSearchParams(rest);
  return `${path.replace(/\d{6,}(_\d+)?/g, "{id}")} ${q.get("metric") ?? q.get("fields") ?? ""}`.trim().slice(0, 200);
};

// Up to 50 reads in one call; each answers on its own. The reads Meta ran out of time for (it
// answers null for those), or had a passing trouble with, are asked once more.
async function batchAll<T>(token: string, requests: string[]): Promise<Piece<T>[]> {
  const out: Piece<T>[] = requests.map(() => ({ body: null }));
  let todo = requests.map((_, i) => i);
  for (let round = 0; round < 2 && todo.length; round++) {
    const late: number[] = [];
    for (let i = 0; i < todo.length; i += 50) {
      const part = todo.slice(i, i + 50);
      const res = await call<({ code?: number; body?: string } | null)[] & MetaError>(
        providerUrl("graph.facebook.com", `/${VERSION}/`),
        { ...form({ access_token: token, include_headers: "false", batch: JSON.stringify(part.map((k) => ({ method: "GET", relative_url: requests[k] }))) }), timeout: 60_000 },
      );
      if (!res.ok || !Array.isArray(res.body)) throw refusal((res.body as MetaError | null)?.error, "batch", res.status);
      const items = res.body;
      part.forEach((k, n) => {
        const item = items[n];
        if (!item) return void late.push(k);
        let body: (T & MetaError) | null = null;
        try {
          body = item.body ? (JSON.parse(item.body) as T & MetaError) : null;
        } catch {
          body = null;
        }
        // An ended sign-in or a rate limit concerns the whole reading, not one piece of it.
        if (ended(body?.error) || limited(body?.error)) throw refusal(body?.error, `batch ${asked(requests[k])}`);
        if (round === 0 && passing(body?.error, item.code ?? 0)) return void late.push(k);
        out[k] = item.code === 200 && body && !body.error ? { body } : { body: null, refused: body?.error ?? { message: `HTTP ${item.code ?? "?"}` } };
      });
    }
    todo = late;
  }
  // Said once per kind of refusal: this is how a name Meta has retired gets noticed.
  const seen = new Map<string, number>();
  out.forEach((piece, k) => {
    if (piece.body) return;
    const line = `${asked(requests[k])}: ${piece.refused ? `${piece.refused.code ?? ""} ${piece.refused.error_subcode ?? ""} ${words(piece.refused.message)}` : "no answer"}`;
    seen.set(line, (seen.get(line) ?? 0) + 1);
  });
  for (const [line, times] of [...seen].slice(0, 8)) console.error("[analytics] meta left out", times > 1 ? `x${times}` : "", line);
  return out;
}

const batch = async <T,>(token: string, requests: string[]) => (await batchAll<T>(token, requests)).map((piece) => piece.body);

// The same fields of many objects (ads, posts), read one by one in batches of 50: Meta retired
// the ?ids= list in v26. Null for an object Meta wouldn't give.
export const readEach = <T,>(token: string, ids: string[], fields: string) => batch<T>(token, ids.map((id) => `${id}?${new URLSearchParams({ fields })}`));

// Every one of these was refused for want of a permission: something the person can fix, so it
// is said with the page. (A name Meta doesn't know is only left out, and logged.)
const lacking = (pieces: Piece<unknown>[]) => (pieces.length > 0 && pieces.every((p) => !p.body) && pieces.some((p) => denied(p.refused)) ? NO_ACCESS : null);

const query = (path: string, params: Record<string, string>) => `${path}?${new URLSearchParams(params)}`;

// Where the next part of a list starts: Meta gives a cursor, or, for lists it cuts by date, a
// date and a token inside the address of the next part. Null: that was the last part.
export type Paging = { cursors?: { after?: string }; next?: string };
export function nextPart(paging: Paging | undefined): Record<string, string> | null {
  if (!paging?.next) return null;
  if (paging.cursors?.after) return { after: paging.cursors.after };
  try {
    const q = new URL(paging.next).searchParams;
    const part = Object.fromEntries(["after", "until", "__paging_token"].flatMap((key) => (q.get(key) ? [[key, q.get(key)!]] : [])));
    return Object.keys(part).length ? part : null;
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------- signing in

type Token = { access_token?: string; expires_in?: number } & MetaError;
type Pages = {
  data?: {
    id?: string;
    name?: string;
    access_token?: string;
    link?: string;
    followers_count?: number;
    fan_count?: number;
    picture?: { data?: { url?: string } };
    instagram_business_account?: { id?: string; username?: string; name?: string; profile_picture_url?: string; followers_count?: number };
  }[];
  paging?: Paging;
};

// The Pages behind a sign-in, each with its own key and the Instagram account linked to it.
// Leaner when Meta refuses: the names and pictures come back with the first reading anyway.
const PAGES_ASK = [
  { fields: "id,name,access_token,link,followers_count,fan_count,picture{url},instagram_business_account{id,username,name,profile_picture_url,followers_count}", limit: "100" },
  { fields: "id,name,access_token,instagram_business_account{id,username}", limit: "50" },
  { fields: "id,name,access_token,instagram_business_account", limit: "25" },
  { fields: "id,name,access_token", limit: "25" },
];

export async function metaExchange(app: MetaApp, code: string, redirectUri: string) {
  const mine = { client_id: app.id, client_secret: app.secret };
  const token = (params: Record<string, string>) => call<Token | null>(providerUrl("graph.facebook.com", `/${VERSION}/oauth/access_token?${new URLSearchParams({ ...mine, ...params })}`));
  const short = await token({ redirect_uri: redirectUri, code });
  if (!short.ok || !short.body?.access_token) {
    console.error("[analytics] meta code", short.body?.error?.code ?? short.status, words(short.body?.error?.message));
    throw new ProviderError("Meta didn't accept the sign-in. Try connecting again.");
  }
  // The key that comes back lasts about an hour; trade it for the 60-day one, whose Page keys
  // don't expire.
  const long = await token({ grant_type: "fb_exchange_token", fb_exchange_token: short.body.access_token });
  if (!long.ok || !long.body?.access_token) {
    console.error("[analytics] meta lasting key", long.body?.error?.code ?? long.status, words(long.body?.error?.message));
    throw new ProviderError("Meta didn't give lasting access. Try connecting again.");
  }
  const user = long.body.access_token;

  const [[me], granted] = await Promise.all([
    ladder(["id,name", "id"], (fields) => graph<{ id?: string; name?: string }>(user, "me", { fields })),
    graph<{ data?: { permission?: string; status?: string }[] }>(user, "me/permissions").catch(() => ({ data: [] })),
  ]);
  if (!me.id) throw new ProviderError("Meta didn't say which account signed in. Try connecting again.");
  const scopes = (granted.data ?? []).filter((p) => p.status === "granted" && p.permission).map((p) => p.permission!);
  const missed: string[] = [];
  if (scopes.length) {
    if (!scopes.includes("read_insights")) missed.push("Facebook numbers");
    if (!scopes.includes("instagram_manage_insights")) missed.push("Instagram numbers");
  }

  const found: Found[] = [];
  const pages: Record<string, string> = {};
  let more: Record<string, string> | null = {};
  let from = 0;
  for (let part = 0; part < 10 && more; part++) {
    const [list, at] = await ladder(PAGES_ASK, (ask) => graph<Pages>(user, "me/accounts", { ...ask, ...more }), from);
    from = at;
    for (const p of list.data ?? []) {
      if (!p.id) continue;
      if (p.access_token) pages[p.id] = p.access_token;
      found.push({ kind: "facebook", externalId: p.id, name: p.name ?? "Facebook Page", url: p.link ?? `https://www.facebook.com/${p.id}`, picture: p.picture?.data?.url ?? null, followers: p.followers_count ?? p.fan_count ?? null });
      const ig = p.instagram_business_account;
      if (ig?.id) {
        found.push({
          kind: "instagram",
          externalId: ig.id,
          name: ig.name || ig.username || "Instagram account",
          handle: ig.username ? `@${ig.username}` : null,
          url: ig.username ? `https://www.instagram.com/${ig.username}/` : null,
          picture: ig.profile_picture_url ?? null,
          followers: ig.followers_count ?? null,
          details: { page: p.id },
        });
      }
    }
    more = nextPart(list.paging);
  }
  return {
    externalId: me.id,
    label: me.name ?? "Facebook account",
    keys: { user, pages } satisfies MetaKeys,
    scopes,
    expiresAt: long.body.expires_in ? new Date(Date.now() + long.body.expires_in * 1000).toISOString() : null,
    found,
    missed,
  };
}

// ---------------------------------------------------------------- reading values

// Meta answers a number in one of two shapes: { total_value: { value } } or { values: [{ value }] }.
type Insight = {
  name?: string;
  values?: { value?: unknown; end_time?: string }[];
  total_value?: { value?: unknown; breakdowns?: { dimension_keys?: string[]; results?: { dimension_values?: string[]; value?: number }[] }[] };
};
export type Insights = { data?: Insight[] };

export const valueOf = (i: Insight | undefined) => (i?.total_value ? num(i.total_value.value) : num(i?.values?.at(-1)?.value));
export const byName = (r: Insights | null) => new Map((r?.data ?? []).map((i) => [i.name ?? "", i]));
const unix = (instant: string) => Math.floor(Date.parse(instant) / 1000);

// ---------------------------------------------------------------- an Instagram account

type Profile = { username?: string; name?: string; profile_picture_url?: string; followers_count?: number };
type Media = {
  data?: { id?: string; caption?: string; media_type?: string; media_product_type?: string; permalink?: string; thumbnail_url?: string; media_url?: string; timestamp?: string; like_count?: number; comments_count?: number }[];
  paging?: Paging;
};

const PROFILE_ASK = ["username,name,profile_picture_url,followers_count", "username,followers_count", "id"];
const MEDIA_ASK = [
  { fields: "id,caption,media_type,media_product_type,permalink,thumbnail_url,media_url,timestamp,like_count,comments_count", limit: "50" },
  { fields: "id,caption,media_type,media_product_type,permalink,timestamp", limit: "25" },
];

// A day's totals, each a name of its own at Meta (all of them: period day, a total over a span).
const DAY_NAMES = ["reach", "views", "total_interactions", "likes", "comments", "shares", "saves", "profile_links_taps"];
// A post's numbers, by kind: a reel and a photo don't have the same ones, and Meta refuses a
// whole read for one name it doesn't give for that kind of post.
export const REEL = ["reach", "views", "likes", "comments", "shares", "saved", "total_interactions", "ig_reels_avg_watch_time", "ig_reels_video_view_total_time"];
const FEED = ["reach", "views", "likes", "comments", "shares", "saved", "total_interactions", "follows", "profile_visits"];
// Asked apart, so an account Meta doesn't give them for loses nothing else (both since December
// 2025; the skip rate is Meta's estimate).
const EXTRA = { reel: ["reels_skip_rate", "reposts"], feed: ["reposts"] };
// What the same post did on Facebook, when it is put there too (since 2026): its views there, and
// the people, likes and comments of both places together. Asked apart for the same reason.
const ACROSS = ["facebook_views", "total_viewers", "total_likes", "total_comments"];
// What the page's views were made on, by Meta's names.
const SURFACE: Record<string, string> = { REEL: "reels", REELS: "reels", POST: "posts", FEED: "posts", CAROUSEL_CONTAINER: "posts", STORY: "stories", AD: "ads", LIVE: "lives" };
// The numbers every post has.
const COMMON = ["reach", "views", "likes", "comments", "shares", "saved", "total_interactions"];

// The stretches the page's viewers are asked for, in days back from now: [from, to].
const VIEW_SPANS: [number, number][] = [[7, 0], [28, 0], [56, 28], [84, 56]];

// Where Meta's days start. Its reference doesn't say; its examples, and what other tools report,
// point to midnight Pacific. The answers that carry an end_time settle it: the zone in which
// those fall on midnight (else the fixed offset they show).
function dayZone(ends: (string | undefined)[], zone: string) {
  const stamps = ends.map((e) => Date.parse(e ?? "")).filter(Number.isFinite);
  if (!stamps.length) return PACIFIC;
  const midnight = (z: string) => stamps.every((t) => partsIn(t, z).hour === 0 && partsIn(t, z).minute === 0);
  for (const z of [PACIFIC, zone, "UTC"]) if (midnight(z)) return z;
  const last = new Date(stamps[stamps.length - 1]);
  if (last.getUTCMinutes()) return PACIFIC;
  // "Etc/GMT+7" is seven hours behind UTC: its midnight is 07:00 there.
  const hour = last.getUTCHours();
  const fixed = hour <= 12 ? `Etc/GMT+${hour}` : `Etc/GMT-${24 - hour}`;
  return validZone(fixed) === fixed ? fixed : PACIFIC;
}

export async function readInstagram(keys: MetaKeys, account: Account, firstTime: boolean): Promise<Reading> {
  const pageId = (account.details as { page?: string } | null)?.page ?? "";
  const id = account.external_id;
  const zone = validZone(account.timezone);
  const end = today(zone);
  const now = Math.floor(Date.now() / 1000);
  const insights = (params: Record<string, string>) => query(`${id}/insights`, params);

  // The first round. Each day name on its own, over the last 24 hours (what Meta counts when no
  // dates are given): the names it answers are the ones asked for every day below, so a name it
  // retires costs that number only. Then the lists, which only exist from 100 followers (Meta
  // refuses them or leaves them empty below that: either way they are just not there yet).
  // Followers gained per day and followers online: the last 30 days at most, the current day
  // excluded, so both stop a day back.
  const span = { since: String(now - 29 * DAY_S), until: String(now - DAY_S) };
  const first = [
    ...DAY_NAMES.map((metric) => insights({ metric, period: "day", metric_type: "total_value" })),
    insights({ metric: "follower_count", period: "day", ...span }),
    insights({ metric: "online_followers", period: "lifetime", ...span }),
    ...["age,gender", "city", "country"].map((breakdown) => insights({ metric: "follower_demographics", period: "lifetime", metric_type: "total_value", timeframe: "this_month", breakdown })),
    // Reach day by day, only for where its days end (see dayZone).
    insights({ metric: "reach", period: "day", metric_type: "time_series", since: String(now - 5 * DAY_S), until: String(now - DAY_S) }),
    // Who saw the page's posts, and on what: the last 7 days, then three stretches of 28 (Meta
    // answers for 30 days at most).
    ...VIEW_SPANS.flatMap(([from, to]) =>
      [
        ["reach", "follow_type"],
        ["views", "media_product_type"],
      ].map(([metric, breakdown]) => insights({ metric, period: "day", metric_type: "total_value", breakdown, since: String(now - from * DAY_S), until: String(now - to * DAY_S) })),
    ),
  ];

  // Read with the linked Page's key, which doesn't expire. Meta's overview allows it, but its
  // reference pages name the person's own key for these reads: when the Page's key is refused,
  // or gets no numbers at all, the person's own is used (it lasts about 60 days, then asks to
  // connect again).
  const own = keys.pages[pageId];
  const candidates = own && own !== keys.user ? [own, keys.user] : [keys.user];
  let token = candidates[0];
  let profile: Profile = {};
  let pieces: Piece<Insights>[] = [];
  for (const [n, key] of candidates.entries()) {
    const last = n === candidates.length - 1;
    try {
      token = key;
      [profile] = await ladder(PROFILE_ASK, (fields) => graph<Profile>(key, id, { fields }));
      pieces = await batchAll<Insights>(key, first);
      if (last || pieces.slice(0, DAY_NAMES.length).some((p) => p.body)) break;
    } catch (e) {
      if (last || !(e instanceof ProviderError) || e.busy) throw e;
    }
  }
  const answered = DAY_NAMES.filter((_, i) => pieces[i]?.body);
  let warning = lacking(pieces.slice(0, DAY_NAMES.length));
  // No name answered, and not for want of a permission: the days are asked for every name all
  // the same (it may be the short read above that Meta refuses, not the names).
  const names = answered.length ? answered : warning ? [] : DAY_NAMES;
  const [newFollowers, online, ages, cities, countries, reachByDay, ...seen] = pieces.slice(DAY_NAMES.length).map((p) => p.body);

  // Each day's totals: one read per day (Meta gives these as a total over a span, not as a
  // series), cut where Meta's own days are cut. A span counts both its ends, so each stops a
  // second before the next day starts. Meta keeps about 90 days; the last few days are read
  // again each time, since they still move for two days.
  const metaZone = dayZone([newFollowers, online, reachByDay].flatMap((r) => (r?.data?.[0]?.values ?? []).map((v) => v.end_time)), zone);
  const days = names.length ? daysEnding(addDays(today(metaZone), -1), firstTime ? 89 : 4) : [];
  const starts = (day: string) => unix(instantAt(day, 0, 0, metaZone));
  const answers = await batch<Insights>(
    token,
    days.map((day) => insights({ metric: names.join(","), period: "day", metric_type: "total_value", since: String(starts(day)), until: String(starts(addDays(day, 1)) - 1) })),
  );

  const out = new Map<string, DayMetrics>();
  days.forEach((metaDay, i) => {
    const m = byName(answers[i]);
    if (!m.size) return;
    const pick = (name: string) => (m.has(name) ? valueOf(m.get(name)) : undefined);
    const row: DayMetrics = {
      reach: pick("reach"),
      views: pick("views"),
      interactions: pick("total_interactions"),
      likes: pick("likes"),
      comments: pick("comments"),
      shares: pick("shares"),
      saves: pick("saves"),
      link_clicks: pick("profile_links_taps"),
    };
    // Kept under the page's own date at the middle of Meta's day (the same date, from the
    // Americas to Europe).
    const day = dayIn((starts(metaDay) + starts(addDays(metaDay, 1))) * 500, zone);
    out.set(day, { ...(out.get(day) ?? {}), ...(Object.fromEntries(Object.entries(row).filter(([, v]) => v !== undefined)) as DayMetrics) });
  });
  // A value's end_time closes the day it counts: the day is the one twelve hours earlier.
  for (const v of newFollowers?.data?.[0]?.values ?? []) {
    if (!v.end_time) continue;
    const day = dayIn(Date.parse(v.end_time) - 12 * 3_600_000, zone);
    out.set(day, { ...(out.get(day) ?? {}), follows: num(v.value) });
  }
  if (profile.followers_count != null) out.set(end, { ...(out.get(end) ?? {}), followers: profile.followers_count });

  const breakdowns: Record<string, unknown[]> = {};
  // Followers online by hour. Meta numbers the hours of its own day, 0 to 23, and the end_time
  // closes that day: hour 0 starts 24 hours before it. Shown in the page's own time.
  const grid = Array.from({ length: 7 }, () => Array.from({ length: 24 }, () => ({ sum: 0, n: 0 })));
  for (const v of online?.data?.[0]?.values ?? []) {
    const closes = Date.parse(v.end_time ?? "");
    if (!Number.isFinite(closes) || !v.value || typeof v.value !== "object") continue;
    for (const [key, count] of Object.entries(v.value as Record<string, unknown>)) {
      const hour = Number(key);
      if (!Number.isInteger(hour) || hour < 0 || hour > 23) continue;
      const local = partsIn(closes - (24 - hour) * 3_600_000, zone);
      const cell = grid[local.weekday]?.[local.hour];
      if (cell) {
        cell.sum += num(count);
        cell.n += 1;
      }
    }
  }
  if (grid.some((row) => row.some((c) => c.n))) breakdowns.online = grid.map((row, weekday) => ({ weekday, hours: row.map((c) => (c.n ? Math.round(c.sum / c.n) : 0)) }) satisfies OnlineRow);

  // A list's rows. Meta names the columns once (dimension_keys) and gives each row's values in
  // that order; when a timeframe was asked, it can come first as a column of its own. So a value
  // is found by its column's name, else counted from the end.
  const rows = (r: Insights | null) => {
    const list = r?.data?.[0]?.total_value?.breakdowns?.[0];
    const keys = list?.dimension_keys ?? [];
    return (list?.results ?? []).map((x) => {
      const values = x.dimension_values ?? [];
      return { value: num(x.value), at: (key: string, fromEnd: number) => (keys.includes(key) ? values[keys.indexOf(key)] : values.at(-fromEnd)) ?? "" };
    });
  };
  const bands = new Map<string, AgeRow>();
  for (const r of rows(ages)) {
    const age = r.at("age", 2);
    const gender = r.at("gender", 1);
    if (!age) continue;
    const row = bands.get(age) ?? { label: age, women: 0, men: 0, other: 0 };
    if (gender === "F") row.women += r.value;
    else if (gender === "M") row.men += r.value;
    else row.other += r.value;
    bands.set(age, row);
  }
  if (bands.size) breakdowns.ages = [...bands.values()].sort((a, b) => a.label.localeCompare(b.label));
  const labels = (r: Insights | null, key: string, name: (v: string) => string): LabelRow[] =>
    rows(r)
      .map((x) => ({ label: name(x.at(key, 1)), value: x.value }))
      .filter((x) => x.label)
      .sort((a, b) => b.value - a.value)
      .slice(0, 12);
  // "Montreal, Quebec" reads better as its first part.
  const cityRows = labels(cities, "city", (v) => v.split(",")[0].trim());
  if (cityRows.length) breakdowns.cities = cityRows;
  const countryRows = labels(countries, "country", countryName);
  if (countryRows.length) breakdowns.countries = countryRows;
  // Each period: the 7 days, the last 28, or the three stretches of 28 together.
  const spansOf: Record<(typeof PERIODS)[number], number[]> = { 7: [0], 28: [1], 90: [1, 2, 3] };
  const summed = (spans: number[], second: 0 | 1, column: string, key: (v: string) => string | undefined): LabelRow[] => {
    const sums = new Map<string, number>();
    for (const span of spans)
      for (const x of rows(seen[span * 2 + second] ?? null)) {
        const label = key(x.at(column, 1));
        if (label) sums.set(label, (sums.get(label) ?? 0) + x.value);
      }
    return [...sums].map(([label, value]) => ({ label, value })).filter((x) => x.value > 0).sort((a, b) => b.value - a.value);
  };
  for (const n of PERIODS) {
    const viewers = summed(spansOf[n], 0, "follow_type", (v) => (v === "FOLLOWER" ? "followers" : v === "NON_FOLLOWER" ? "others" : undefined));
    if (viewers.length) breakdowns[`viewers:${n}`] = viewers;
    const surfaces = summed(spansOf[n], 1, "media_product_type", (v) => SURFACE[v]);
    if (surfaces.length) breakdowns[`surfaces:${n}`] = surfaces;
  }

  // The latest posts. When Meta refuses the list itself, the page's numbers are still kept.
  const media: NonNullable<Media["data"]> = [];
  try {
    let more: Record<string, string> | null = {};
    let from = 0;
    for (let part = 0; part < (firstTime ? 3 : 1) && more; part++) {
      const [list, at] = await ladder(MEDIA_ASK, (ask) => graph<Media>(token, `${id}/media`, { ...ask, ...more }), from);
      from = at;
      media.push(...(list.data ?? []).filter((m) => m.id && m.timestamp));
      more = nextPart(list.paging);
    }
  } catch (e) {
    if (!(e instanceof ProviderError) || e.expired || e.busy) throw e;
    if (e.status === 403) warning ??= e.message;
  }

  // Each post's numbers, by kind. Refused: the numbers every post has. Still refused: a few
  // posts are asked name by name, which shows the names Meta gives for that kind, and the
  // others are asked for those. (Refused all round for want of a permission: not asked again.)
  const isReel = (m: (typeof media)[number]) => m.media_product_type === "REELS";
  const numbersOf = (i: number, metric: string[]) => query(`${media[i].id}/insights`, { metric: metric.join(",") });
  const asks = await batchAll<Insights>(token, media.map((m, i) => numbersOf(i, isReel(m) ? REEL : FEED)));
  const numbers = asks.map((p) => p.body);
  const shut = lacking(asks);
  warning ??= shut;
  const open = () => (shut ? [] : media.map((_, i) => i).filter((i) => !numbers[i] && asks[i].refused?.error_subcode !== BEFORE_PROFESSIONAL));
  const common = open();
  if (common.length) (await batch<Insights>(token, common.map((i) => numbersOf(i, COMMON)))).forEach((answer, k) => (numbers[common[k]] = answer));
  for (const reels of [true, false]) {
    const left = open().filter((i) => isReel(media[i]) === reels);
    if (!left.length) continue;
    const list = reels ? REEL : FEED;
    const sample = left.slice(0, 3);
    const singles = await batch<Insights>(token, sample.flatMap((i) => list.map((name) => numbersOf(i, [name]))));
    const known = list.filter((_, n) => sample.some((_, s) => singles[s * list.length + n]));
    sample.forEach((i, s) => {
      const data = list.flatMap((_, n) => singles[s * list.length + n]?.data ?? []);
      if (data.length) numbers[i] = { data };
    });
    const others = left.slice(3);
    if (known.length && others.length) (await batch<Insights>(token, others.map((i) => numbersOf(i, known)))).forEach((answer, k) => (numbers[others[k]] = answer));
  }

  // The extra numbers: tried on the first posts of a kind, then asked for the rest if one came.
  const extra: Insight[][] = media.map(() => []);
  if (!shut)
    for (const [reels, list] of [[true, EXTRA.reel], [false, EXTRA.feed], [true, ACROSS], [false, ACROSS]] as const) {
      const mine = media.map((_, i) => i).filter((i) => isReel(media[i]) === reels && numbers[i]);
      const tries = mine.slice(0, 2).flatMap((i) => list.map((name) => ({ i, name })));
      if (!tries.length) continue;
      const known = new Set((await batch<Insights>(token, tries.map((x) => numbersOf(x.i, [x.name])))).flatMap((answer, k) => (answer ? [tries[k].name] : [])));
      if (known.size) (await batch<Insights>(token, mine.map((i) => numbersOf(i, [...known])))).forEach((answer, k) => extra[mine[k]].push(...(answer?.data ?? [])));
    }

  const posts: ReadPost[] = media.map((m, i) => {
    const n = byName(numbers[i]);
    const more = byName({ data: extra[i] });
    const also = (name: string) => (more.has(name) ? Math.max(0, valueOf(more.get(name))) : undefined);
    // "The percentage of views from people who skipped during the first 3 seconds": 38 or 0.38.
    const skipped = more.has("reels_skip_rate") ? valueOf(more.get("reels_skip_rate")) : 0;
    const get = (name: string) => (n.has(name) ? valueOf(n.get(name)) : undefined);
    const likes = get("likes") ?? m.like_count;
    const comments = get("comments") ?? m.comments_count;
    const kind: PostKind = isReel(m) ? "reel" : m.media_type === "CAROUSEL_ALBUM" ? "carousel" : m.media_type === "VIDEO" ? "video" : "image";
    const metrics: PostMetrics = {
      views: get("views"),
      reach: get("reach"),
      likes,
      comments,
      shares: get("shares"),
      saves: get("saved"),
      interactions: get("total_interactions") ?? (likes ?? 0) + (comments ?? 0) + (get("shares") ?? 0) + (get("saved") ?? 0),
      follows: get("follows"),
      // Meta gives watch times in milliseconds.
      ...(n.has("ig_reels_avg_watch_time") ? { avg_watch_seconds: Math.round(valueOf(n.get("ig_reels_avg_watch_time")) / 100) / 10 } : {}),
      ...(n.has("ig_reels_video_view_total_time") ? { watch_minutes: Math.round(valueOf(n.get("ig_reels_video_view_total_time")) / 60_000) } : {}),
      ...(skipped > 0 && skipped <= 100 ? { skip_rate: skipped > 1 ? skipped / 100 : skipped } : {}),
      reposts: also("reposts"),
      profile_visits: get("profile_visits"),
      facebook_views: also("facebook_views"),
      total_reach: also("total_viewers"),
      total_likes: also("total_likes"),
      total_comments: also("total_comments"),
    };
    return {
      externalId: m.id!,
      kind,
      caption: m.caption ?? null,
      url: m.permalink ?? null,
      // Meta leaves media_url out of a video with licensed music: the thumbnail is what is shown.
      thumbnail: m.thumbnail_url ?? (m.media_type === "VIDEO" ? null : (m.media_url ?? null)),
      postedAt: new Date(m.timestamp!).toISOString(),
      metrics: Object.fromEntries(Object.entries(metrics).filter(([, v]) => v !== undefined)) as PostMetrics,
    };
  });

  return {
    profile: { name: profile.name || profile.username, ...(profile.username ? { handle: `@${profile.username}`, url: `https://www.instagram.com/${profile.username}/` } : {}), picture: profile.profile_picture_url ?? null, followers: profile.followers_count ?? null },
    days: [...out].map(([day, metrics]) => ({ day, metrics })),
    posts,
    breakdowns,
    warning,
  };
}

// The posts of an Instagram account's first two days, for the timer (sync.ts): a short list, then
// the numbers of those that are `due`. Nothing else is read, so it can be asked often.
export type YoungPost = { externalId: string; postedAt: string };
export async function youngPosts(keys: MetaKeys, account: Account, due: (posts: YoungPost[]) => Promise<YoungPost[]>): Promise<{ post: YoungPost; metrics: PostMetrics }[]> {
  const token = keys.pages[(account.details as { page?: string } | null)?.page ?? ""] ?? keys.user;
  const list = await graph<Media>(token, `${account.external_id}/media`, { fields: "id,timestamp", limit: "8" });
  const since = Date.now() - HOURLY * 3_600_000;
  const young = (list.data ?? []).flatMap((m) => (m.id && Date.parse(m.timestamp ?? "") > since ? [{ externalId: m.id, postedAt: new Date(m.timestamp!).toISOString() }] : []));
  const wanted = young.length ? await due(young) : [];
  if (!wanted.length) return [];
  const answers = await batch<Insights>(token, wanted.map((p) => query(`${p.externalId}/insights`, { metric: COMMON.join(",") })));
  return wanted.flatMap((post, i) => {
    const n = byName(answers[i]);
    if (!n.has("views") && !n.has("reach")) return [];
    const get = (name: string) => (n.has(name) ? { [name === "saved" ? "saves" : name === "total_interactions" ? "interactions" : name]: valueOf(n.get(name)) } : {});
    return [{ post, metrics: Object.assign({}, ...COMMON.map(get)) as PostMetrics }];
  });
}

// New links to the pictures of these posts, by their id at Meta: the ones stored with a post stop
// working after a few days.
export async function freshPictures(keys: MetaKeys, account: Account & { kind: string }, ids: string[]): Promise<Map<string, string>> {
  const instagram = account.kind === "instagram";
  const token = keys.pages[instagram ? ((account.details as { page?: string } | null)?.page ?? "") : account.external_id] ?? keys.user;
  const found = await readEach<{ media_type?: string; thumbnail_url?: string; media_url?: string; full_picture?: string }>(token, ids, instagram ? "id,media_type,thumbnail_url,media_url" : "id,full_picture");
  const out = new Map<string, string>();
  ids.forEach((id, i) => {
    const p = found[i];
    const url = p?.full_picture ?? p?.thumbnail_url ?? (p?.media_type === "VIDEO" ? null : p?.media_url);
    if (url) out.set(id, url);
  });
  return out;
}

// ---------------------------------------------------------------- a Facebook Page

type PageInfo = { name?: string; link?: string; followers_count?: number; fan_count?: number; picture?: { data?: { url?: string } } };
type PagePosts = {
  data?: {
    id?: string;
    message?: string;
    created_time?: string;
    permalink_url?: string;
    full_picture?: string;
    status_type?: string;
    shares?: { count?: number };
    attachments?: { data?: { media_type?: string; type?: string }[] };
    reactions?: { summary?: { total_count?: number } };
    comments?: { summary?: { total_count?: number } };
  }[];
  paging?: Paging;
};

// A post's views by people who follow the Page and by the others. Meta writes a split in one of
// three shapes: columns and rows, one object by value, or a value a line with its name beside it.
export function followersApart(i: Insight | undefined): Pick<PostMetrics, "follower_views" | "other_views"> {
  const yes = (v: unknown) => /^(true|1|yes|follower)$/i.test(String(v));
  const pairs: [unknown, unknown][] = [
    ...(i?.total_value?.breakdowns?.[0]?.results ?? []).map((r): [unknown, unknown] => [r.dimension_values?.at(-1), r.value]),
    ...(i?.values ?? []).flatMap((v): [unknown, unknown][] => {
      const named = (v as { is_from_followers?: unknown }).is_from_followers;
      if (named !== undefined) return [[named, v.value]];
      return v.value && typeof v.value === "object" ? Object.entries(v.value) : [];
    }),
  ];
  if (!pairs.length) return {};
  const sum = (mine: boolean) => pairs.filter(([k]) => yes(k) === mine).reduce((s, [, v]) => s + num(v), 0);
  return sum(true) + sum(false) > 0 ? { follower_views: sum(true), other_views: sum(false) } : {};
}

// How many viewers are still there along a video: Meta gives shares by step ("0", "1"...), of 1 or
// of 100. Kept as shares of 1, starting from everyone.
export function curveOf(i: Insight | undefined): number[] | null {
  const raw = i?.values?.at(-1)?.value;
  if (!raw || typeof raw !== "object") return null;
  const steps = Array.isArray(raw) ? raw.map(num) : Object.entries(raw).filter(([k]) => Number.isFinite(Number(k))).sort(([a], [b]) => Number(a) - Number(b)).map(([, v]) => num(v));
  const top = Math.max(0, ...steps);
  if (steps.length < 5 || !(top > 0)) return null;
  const whole = top > 1.5 ? 100 : 1;
  return steps.map((v) => Math.round(Math.min(1, Math.max(0, v / whole)) * 1000) / 1000);
}

const PAGE_ASK = ["name,link,followers_count,fan_count,picture{url}", "name,followers_count", "name"];
// A Page's posts: 50 at a time (Meta allows 100, and refuses big answers: "reduce the amount of
// data you're asking for"), then without the comment counts, then the bare posts.
const POST_FIELDS = "id,message,created_time,permalink_url,full_picture,status_type,shares,attachments{media_type,type},reactions.summary(total_count).limit(0)";
const POSTS_ASK = [
  { fields: `${POST_FIELDS},comments.summary(total_count).limit(0)`, limit: "50" },
  { fields: POST_FIELDS, limit: "50" },
  { fields: "id,message,created_time,permalink_url,full_picture,status_type", limit: "25" },
];

// What each of the Page's daily numbers is stored as. The names are the ones in Meta's reference
// for v27.0 (page_impressions, page_fans and their families are gone since 2025 and 2026).
const PAGE_DAILY: [string, keyof DayMetrics | "unfollows"][] = [
  ["page_media_view", "views"],
  ["page_total_media_view_unique", "reach"],
  ["page_views_total", "profile_visits"],
  ["page_follows", "followers"],
  ["page_daily_follows_unique", "follows"],
  ["page_daily_unfollows_unique", "unfollows"],
  ["page_post_engagements", "interactions"],
];

export async function readFacebook(keys: MetaKeys, account: Account, firstTime: boolean): Promise<Reading> {
  const id = account.external_id;
  const token = keys.pages[id];
  // This Page only: the sign-in's other pages keep being read.
  if (!token) throw new ProviderError("This Page's access is missing. Connect Instagram and Facebook again, and tick this Page.", { status: 403 });

  const [page] = await ladder(PAGE_ASK, (fields) => graph<PageInfo>(token, id, { fields }));
  const followers = page.followers_count ?? page.fan_count ?? null;

  // Up to 90 days per read. One read per number, so one that Meta retires doesn't take the
  // others with it. (A Page under 100 likes, or without the insights permission, gets empty
  // answers: its days just stay empty.)
  const now = Math.floor(Date.now() / 1000);
  const since = String(now - (firstTime ? 89 : 6) * DAY_S);
  const daily = await batchAll<Insights>(token, PAGE_DAILY.map(([metric]) => query(`${id}/insights`, { metric, period: "day", since, until: String(now) })));
  let warning = lacking(daily);
  const out = new Map<string, DayMetrics & { unfollows?: number }>();
  PAGE_DAILY.forEach(([, name], i) => {
    for (const v of daily[i].body?.data?.[0]?.values ?? []) {
      if (!v.end_time || typeof v.value !== "number") continue;
      // Page days are Pacific days; a value's end_time closes the day it counts.
      const day = dayIn(Date.parse(v.end_time) - 12 * 3_600_000, PACIFIC);
      out.set(day, { ...(out.get(day) ?? {}), [name]: v.value });
    }
  });
  const days = [...out].map(([day, m]) => {
    const { unfollows, ...rest } = m;
    return { day, metrics: { ...rest, ...(rest.follows != null ? { follows: rest.follows - (unfollows ?? 0) } : {}) } as DayMetrics };
  });
  if (followers != null) {
    const day = today(PACIFIC);
    const at = days.find((d) => d.day === day);
    if (at) at.metrics.followers = followers;
    else days.push({ day, metrics: { followers } });
  }

  // The latest posts. When Meta refuses the list itself, the page's numbers are still kept.
  const found: NonNullable<PagePosts["data"]> = [];
  try {
    let more: Record<string, string> | null = {};
    let from = 0;
    for (let part = 0; part < (firstTime ? 2 : 1) && more; part++) {
      const [list, at] = await ladder(POSTS_ASK, (ask) => graph<PagePosts>(token, `${id}/posts`, { ...ask, ...more }), from);
      from = at;
      found.push(...(list.data ?? []).filter((p) => p.id && p.created_time));
      more = nextPart(list.paging);
    }
  } catch (e) {
    if (!(e instanceof ProviderError) || e.expired || e.busy) throw e;
    if (e.status === 403) warning ??= e.message;
  }
  const numbers = await batch<Insights>(token, found.map((p) => query(`${p.id}/insights`, { metric: "post_media_view,post_total_media_view_unique" })));
  const refused = found.map((_, i) => i).filter((i) => !numbers[i]);
  if (refused.length) (await batch<Insights>(token, refused.map((i) => query(`${found[i].id}/insights`, { metric: "post_media_view" })))).forEach((answer, k) => (numbers[refused[k]] = answer));
  const typeOf = (p: (typeof found)[number]) => p.attachments?.data?.[0]?.media_type ?? p.attachments?.data?.[0]?.type ?? "";
  const isVideo = (p: (typeof found)[number]) => typeOf(p).includes("video") || p.status_type === "added_video";
  // Who saw each of the latest posts (followers or not), and how long its videos were watched. Each
  // tried on two posts first: one Meta refuses there isn't asked for the others.
  const latest = found.map((_, i) => i).filter((i) => numbers[i]).slice(0, 30);
  const each = async (from: number[], ask: Record<string, string>) => {
    const read = (part: number[]) => batch<Insights>(token, part.map((i) => query(`${found[i].id}/insights`, { period: "lifetime", ...ask })));
    const first = await read(from.slice(0, 2));
    const all = first.some((r) => r?.data?.length) ? [...first, ...(await read(from.slice(2)))] : first;
    return new Map(from.map((i, k) => [i, all[k]?.data?.[0]]));
  };
  const videos = latest.filter((i) => isVideo(found[i]));
  const [whose, curves, watched] = await Promise.all([each(latest, { metric: "post_media_view", breakdown: "is_from_followers" }), each(videos, { metric: "post_video_retention_graph" }), each(videos, { metric: "post_video_avg_time_watched" })]);
  const posts: ReadPost[] = found.map((p, i) => {
    const n = byName(numbers[i]);
    const type = typeOf(p);
    const split = followersApart(whose.get(i));
    const curve = curveOf(curves.get(i));
    const average = valueOf(watched.get(i));
    const kind: PostKind = isVideo(p) ? "video" : type === "album" ? "carousel" : type === "photo" ? "image" : type === "link" || type === "share" ? "link" : p.full_picture ? "image" : "text";
    const likes = p.reactions?.summary?.total_count ?? 0;
    const comments = p.comments?.summary?.total_count ?? 0;
    const shares = p.shares?.count ?? 0;
    return {
      externalId: p.id!,
      kind,
      caption: p.message ?? null,
      url: p.permalink_url ?? null,
      thumbnail: p.full_picture ?? null,
      postedAt: new Date(p.created_time!).toISOString(),
      metrics: {
        ...(n.has("post_media_view") ? { views: valueOf(n.get("post_media_view")) } : {}),
        ...(n.has("post_total_media_view_unique") ? { reach: valueOf(n.get("post_total_media_view_unique")) } : {}),
        likes,
        comments,
        shares,
        interactions: likes + comments + shares,
        ...split,
        ...(curve ? { curve } : {}),
        // In milliseconds, as Instagram's.
        ...(average > 0 ? { avg_watch_seconds: Math.round(average / 100) / 10 } : {}),
      },
    };
  });

  return { profile: { name: page.name, url: page.link ?? null, picture: page.picture?.data?.url ?? null, followers }, days, posts, breakdowns: {}, warning };
}

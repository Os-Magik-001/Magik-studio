import "server-only";
import { ProviderError, call, form, num, providerUrl } from "./http";
import { countryName } from "./google";
import { addDays, dayIn, daysEnding, instantAt, partsIn, today, validZone } from "./time";
import type { AgeRow, DayMetrics, Found, LabelRow, OnlineRow, PostKind, PostMetrics, ReadPost, Reading } from "./types";

// Meta: one Facebook sign-in covers the Facebook Pages a person manages and the Instagram
// professional accounts linked to them. Written against Graph API v27.0 (November 2026): the
// metric names changed a lot in 2025 and 2026 (impressions became views, the fan and impression
// metrics of Pages were removed), so anything read here is asked for one piece at a time and a
// piece Meta refuses is skipped rather than failing the page.

export const metaConfigured = () => !!(process.env.META_APP_ID && process.env.META_APP_SECRET);

const VERSION = process.env.META_GRAPH_VERSION || "v27.0";
const SCOPES = ["pages_show_list", "pages_read_engagement", "pages_read_user_content", "read_insights", "instagram_basic", "instagram_manage_insights", "business_management"];
const PACIFIC = "America/Los_Angeles";

// The person's own key (about 60 days) and one key per Page, which doesn't expire.
export type MetaKeys = { user: string; pages: Record<string, string> };

type Account = { external_id: string; timezone: string; details: unknown; followers: number | null };

export function metaAuthorizeUrl(redirectUri: string, state: string) {
  const query = new URLSearchParams({ client_id: process.env.META_APP_ID ?? "", redirect_uri: redirectUri, state, response_type: "code" });
  // An app set up with "Facebook Login for Business" names its permissions in a configuration.
  if (process.env.META_LOGIN_CONFIG_ID) query.set("config_id", process.env.META_LOGIN_CONFIG_ID);
  else query.set("scope", SCOPES.join(","));
  return providerUrl("www.facebook.com", `/${VERSION}/dialog/oauth?${query}`);
}

type MetaError = { error?: { message?: string; type?: string; code?: number; error_subcode?: number } };

function refusal(error: MetaError["error"], where: string): ProviderError {
  const code = error?.code ?? 0;
  console.error("[analytics] meta", where, code, error?.error_subcode ?? "", error?.message ?? "");
  if (code === 190 || code === 102) return new ProviderError("Meta's access ended (the password changed, access was removed, or it expired). Connect Instagram and Facebook again.", { expired: true, status: 401 });
  if ([4, 17, 32, 341, 613, 80001, 80002].includes(code)) return new ProviderError("Meta asked us to slow down. The numbers will update later today.", { busy: true, status: 429 });
  if (code === 10 || code === 3 || (code >= 200 && code <= 299)) return new ProviderError("Meta didn't give access to this. Connect again, accept every permission, and use an account that manages the page.", { status: 403 });
  if (code === 1 || code === 2) return new ProviderError("Meta didn't answer. Try again in a few minutes.", { busy: true, status: 503 });
  return new ProviderError("Meta couldn't give these numbers.", { status: 400 });
}

async function graph<T>(token: string, path: string, params: Record<string, string> = {}): Promise<T> {
  const res = await call<T & MetaError>(providerUrl("graph.facebook.com", `/${VERSION}/${path}?${new URLSearchParams({ ...params, access_token: token })}`));
  if (res.ok && !res.body?.error) return res.body;
  throw refusal(res.body?.error, path.replace(/\d{6,}/g, "{id}"));
}

// Up to 50 reads in one call; each answers on its own (null: refused or timed out).
async function batch<T>(token: string, requests: string[]): Promise<(T | null)[]> {
  const out: (T | null)[] = [];
  for (let i = 0; i < requests.length; i += 50) {
    const part = requests.slice(i, i + 50);
    const res = await call<({ code?: number; body?: string } | null)[] & MetaError>(
      providerUrl("graph.facebook.com", `/${VERSION}/`),
      { ...form({ access_token: token, include_headers: "false", batch: JSON.stringify(part.map((relative_url) => ({ method: "GET", relative_url }))) }), timeout: 60_000 },
    );
    if (!res.ok || !Array.isArray(res.body)) throw refusal((res.body as MetaError)?.error, "batch");
    for (const item of res.body) {
      let body: (T & MetaError) | null = null;
      try {
        body = item?.body ? (JSON.parse(item.body) as T & MetaError) : null;
      } catch {
        body = null;
      }
      // An ended sign-in or a rate limit concerns the whole reading, not one piece of it.
      const code = body?.error?.code ?? 0;
      if (code === 190 || [4, 17, 32, 613, 80001, 80002].includes(code)) throw refusal(body?.error, "batch item");
      out.push(item?.code === 200 && body && !body.error ? body : null);
    }
  }
  return out;
}

const query = (path: string, params: Record<string, string>) => `${path}?${new URLSearchParams(params)}`;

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
  paging?: { cursors?: { after?: string }; next?: string };
};

export async function metaExchange(code: string, redirectUri: string) {
  const app = { client_id: process.env.META_APP_ID ?? "", client_secret: process.env.META_APP_SECRET ?? "" };
  const token = (params: Record<string, string>) => call<Token>(providerUrl("graph.facebook.com", `/${VERSION}/oauth/access_token?${new URLSearchParams({ ...app, ...params })}`));
  const short = await token({ redirect_uri: redirectUri, code });
  if (!short.ok || !short.body?.access_token) {
    console.error("[analytics] meta code", short.body?.error?.message ?? short.status);
    throw new ProviderError("Meta didn't accept the sign-in. Try connecting again.");
  }
  // The key that comes back lasts about an hour; trade it for the 60-day one, whose Page keys
  // don't expire.
  const long = await token({ grant_type: "fb_exchange_token", fb_exchange_token: short.body.access_token });
  if (!long.ok || !long.body?.access_token) throw new ProviderError("Meta didn't give lasting access. Try connecting again.");
  const user = long.body.access_token;

  const [me, granted] = await Promise.all([
    graph<{ id?: string; name?: string }>(user, "me", { fields: "id,name" }),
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
  let after = "";
  for (let page = 0; page < 10; page++) {
    const list = await graph<Pages>(user, "me/accounts", {
      fields: "id,name,access_token,link,followers_count,fan_count,picture{url},instagram_business_account{id,username,name,profile_picture_url,followers_count}",
      limit: "100",
      ...(after ? { after } : {}),
    });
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
    after = list.paging?.next ? (list.paging.cursors?.after ?? "") : "";
    if (!after) break;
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
type Insights = { data?: Insight[] };

const valueOf = (i: Insight | undefined) => (i?.total_value ? num(i.total_value.value) : num(i?.values?.at(-1)?.value));
const byName = (r: Insights | null) => new Map((r?.data ?? []).map((i) => [i.name ?? "", i]));
const unix = (instant: string) => String(Math.floor(Date.parse(instant) / 1000));

// ---------------------------------------------------------------- an Instagram account

type Media = {
  data?: { id?: string; caption?: string; media_type?: string; media_product_type?: string; permalink?: string; thumbnail_url?: string; media_url?: string; timestamp?: string; like_count?: number; comments_count?: number }[];
  paging?: { cursors?: { after?: string }; next?: string };
};

const DAY_NAMES = "reach,views,accounts_engaged,total_interactions,likes,comments,shares,saves,profile_links_taps";
const REEL = "reach,views,likes,comments,shares,saved,total_interactions,ig_reels_avg_watch_time,ig_reels_video_view_total_time";
const FEED = "reach,views,likes,comments,shares,saved,total_interactions,follows,profile_visits";
// Asked in turn when Meta refuses a list for a post (it refuses the whole list for one name it
// doesn't give for that kind of post): the full list, the numbers every post has, the least.
const COMMON = "reach,views,likes,comments,shares,saved,total_interactions";
const BASIC = "reach,saved,total_interactions";

export async function readInstagram(keys: MetaKeys, account: Account, firstTime: boolean): Promise<Reading> {
  const pageId = (account.details as { page?: string } | null)?.page ?? "";
  const id = account.external_id;
  const zone = validZone(account.timezone);
  const end = today(zone);

  // Read with the linked Page's key, which doesn't expire. If Meta wants the person's own key
  // for this account, use that one (it lasts about 60 days, then asks to connect again).
  type Profile = { username?: string; name?: string; profile_picture_url?: string; followers_count?: number };
  const about = (key: string) => graph<Profile>(key, id, { fields: "username,name,profile_picture_url,followers_count" });
  let token = keys.pages[pageId] ?? keys.user;
  let profile: Profile;
  try {
    profile = await about(token);
  } catch (e) {
    if (token === keys.user || !(e instanceof ProviderError) || e.busy) throw e;
    token = keys.user;
    profile = await about(token);
  }

  // Each day's totals: one read per day (Meta gives these as a total over a span, not as a
  // series). Meta keeps about 90 days; the last few days are read again each time, since they
  // still move for two days.
  const days = daysEnding(addDays(end, -1), firstTime ? 89 : 4);
  const dayReads = days.map((day) =>
    query(`${id}/insights`, { metric: DAY_NAMES, period: "day", metric_type: "total_value", since: unix(instantAt(day, 0, 0, zone)), until: unix(instantAt(addDays(day, 1), 0, 0, zone)) }),
  );
  const side = [
    // New followers per day: the last 30 days, the current one excluded.
    query(`${id}/insights`, { metric: "follower_count", period: "day", since: unix(instantAt(addDays(end, -29), 0, 0, zone)), until: unix(instantAt(end, 0, 0, zone)) }),
    query(`${id}/insights`, { metric: "online_followers", period: "lifetime", since: unix(instantAt(addDays(end, -28), 0, 0, zone)), until: unix(instantAt(end, 0, 0, zone)) }),
    ...["age,gender", "city", "country"].map((breakdown) => query(`${id}/insights`, { metric: "follower_demographics", period: "lifetime", metric_type: "total_value", timeframe: "this_month", breakdown })),
  ];
  const answers = await batch<Insights>(token, [...dayReads, ...side]);
  const [newFollowers, online, ages, cities, countries] = answers.slice(days.length);

  const out = new Map<string, DayMetrics>();
  days.forEach((day, i) => {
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
    out.set(day, Object.fromEntries(Object.entries(row).filter(([, v]) => v !== undefined)) as DayMetrics);
  });
  // A value's end_time closes the day it counts: the day is the one twelve hours earlier.
  for (const v of newFollowers?.data?.[0]?.values ?? []) {
    if (!v.end_time) continue;
    const day = dayIn(Date.parse(v.end_time) - 12 * 3_600_000, zone);
    out.set(day, { ...(out.get(day) ?? {}), follows: num(v.value) });
  }
  if (profile.followers_count != null) out.set(end, { ...(out.get(end) ?? {}), followers: profile.followers_count });

  const breakdowns: Record<string, unknown[]> = {};
  // Followers online by hour: Meta's hours are Pacific hours; shown in the page's own time.
  const grid = Array.from({ length: 7 }, () => Array.from({ length: 24 }, () => ({ sum: 0, n: 0 })));
  for (const v of online?.data?.[0]?.values ?? []) {
    if (!v.end_time || !v.value || typeof v.value !== "object") continue;
    const pacificDay = dayIn(Date.parse(v.end_time) - 12 * 3_600_000, PACIFIC);
    for (const [hour, count] of Object.entries(v.value as Record<string, number>)) {
      const local = partsIn(instantAt(pacificDay, Number(hour), 0, PACIFIC), zone);
      const cell = grid[local.weekday]?.[local.hour];
      if (cell) {
        cell.sum += num(count);
        cell.n += 1;
      }
    }
  }
  if (grid.some((row) => row.some((c) => c.n))) breakdowns.online = grid.map((row, weekday) => ({ weekday, hours: row.map((c) => (c.n ? Math.round(c.sum / c.n) : 0)) }) satisfies OnlineRow);

  const results = (r: Insights | null) => r?.data?.[0]?.total_value?.breakdowns?.[0]?.results ?? [];
  const bands = new Map<string, AgeRow>();
  for (const r of results(ages)) {
    const [age, gender] = r.dimension_values ?? [];
    if (!age) continue;
    const row = bands.get(age) ?? { label: age, women: 0, men: 0, other: 0 };
    if (gender === "F") row.women += num(r.value);
    else if (gender === "M") row.men += num(r.value);
    else row.other += num(r.value);
    bands.set(age, row);
  }
  if (bands.size) breakdowns.ages = [...bands.values()].sort((a, b) => a.label.localeCompare(b.label));
  const labels = (r: Insights | null, name: (v: string) => string): LabelRow[] =>
    results(r)
      .map((x) => ({ label: name(x.dimension_values?.[0] ?? ""), value: num(x.value) }))
      .filter((x) => x.label)
      .sort((a, b) => b.value - a.value)
      .slice(0, 12);
  // "Montreal, Quebec" reads better as its first part.
  if (results(cities).length) breakdowns.cities = labels(cities, (v) => v.split(",")[0].trim());
  if (results(countries).length) breakdowns.countries = labels(countries, countryName);

  // The latest posts, then each one's numbers (asked by kind: a reel and a photo don't have the
  // same ones, and Meta refuses a whole read for one name it doesn't know for that kind).
  const media: NonNullable<Media["data"]> = [];
  let after = "";
  for (let page = 0; page < (firstTime ? 3 : 1); page++) {
    const list = await graph<Media>(token, `${id}/media`, { fields: "id,caption,media_type,media_product_type,permalink,thumbnail_url,media_url,timestamp,like_count,comments_count", limit: "50", ...(after ? { after } : {}) });
    media.push(...(list.data ?? []).filter((m) => m.id && m.timestamp));
    after = list.paging?.next ? (list.paging.cursors?.after ?? "") : "";
    if (!after) break;
  }
  const isReel = (m: (typeof media)[number]) => m.media_product_type === "REELS";
  const numbers = await batch<Insights>(token, media.map((m) => query(`${m.id}/insights`, { metric: isReel(m) ? REEL : FEED })));
  for (const metric of [COMMON, BASIC]) {
    const refused = media.map((_, i) => i).filter((i) => !numbers[i]);
    if (!refused.length) break;
    const again = await batch<Insights>(token, refused.map((i) => query(`${media[i].id}/insights`, { metric })));
    refused.forEach((i, k) => (numbers[i] = again[k]));
  }
  const posts: ReadPost[] = media.map((m, i) => {
    const n = byName(numbers[i]);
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
    };
    return {
      externalId: m.id!,
      kind,
      caption: m.caption ?? null,
      url: m.permalink ?? null,
      thumbnail: m.thumbnail_url ?? (m.media_type === "VIDEO" ? null : (m.media_url ?? null)),
      postedAt: new Date(m.timestamp!).toISOString(),
      metrics: Object.fromEntries(Object.entries(metrics).filter(([, v]) => v !== undefined)) as PostMetrics,
    };
  });

  return {
    profile: { name: profile.name || profile.username, handle: profile.username ? `@${profile.username}` : null, picture: profile.profile_picture_url ?? null, followers: profile.followers_count ?? null, url: profile.username ? `https://www.instagram.com/${profile.username}/` : null },
    days: [...out].map(([day, metrics]) => ({ day, metrics })),
    posts,
    breakdowns,
  };
}

// ---------------------------------------------------------------- a Facebook Page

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
};

// What each of the Page's daily numbers is stored as. The names are the ones valid since the
// 2025 and 2026 removals (page_impressions, page_fans and their families are gone).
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
  if (!token) throw new ProviderError("This Page's access is missing. Connect Instagram and Facebook again, and tick this Page.", { expired: true });

  const page = await graph<{ name?: string; link?: string; followers_count?: number; fan_count?: number; picture?: { data?: { url?: string } } }>(token, id, { fields: "name,link,followers_count,fan_count,picture{url}" });
  const followers = page.followers_count ?? page.fan_count ?? null;

  // Up to 90 days per read. One read per number, so one that Meta retires doesn't take the
  // others with it.
  const now = Math.floor(Date.now() / 1000);
  const since = String(now - (firstTime ? 89 : 6) * 86_400);
  const daily = await batch<Insights>(token, PAGE_DAILY.map(([metric]) => query(`${id}/insights`, { metric, period: "day", since, until: String(now) })));
  const out = new Map<string, DayMetrics & { unfollows?: number }>();
  PAGE_DAILY.forEach(([, name], i) => {
    for (const v of daily[i]?.data?.[0]?.values ?? []) {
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

  const fields = (comments: boolean) => `id,message,created_time,permalink_url,full_picture,status_type,shares,attachments{media_type,type},reactions.summary(total_count).limit(0)${comments ? ",comments.summary(total_count).limit(0)" : ""}`;
  const list = await graph<PagePosts>(token, `${id}/posts`, { fields: fields(true), limit: firstTime ? "100" : "50" }).catch((e) => {
    if (e instanceof ProviderError && (e.expired || e.busy)) throw e;
    return graph<PagePosts>(token, `${id}/posts`, { fields: fields(false), limit: "50" });
  });
  const found = (list.data ?? []).filter((p) => p.id && p.created_time);
  let numbers = await batch<Insights>(token, found.map((p) => query(`${p.id}/insights`, { metric: "post_media_view,post_total_media_view_unique,post_clicks" })));
  const refused = found.map((_, i) => i).filter((i) => !numbers[i]);
  if (refused.length) {
    const again = await batch<Insights>(token, refused.map((i) => query(`${found[i].id}/insights`, { metric: "post_media_view" })));
    numbers = numbers.slice();
    refused.forEach((i, k) => (numbers[i] = again[k]));
  }
  const posts: ReadPost[] = found.map((p, i) => {
    const n = byName(numbers[i]);
    const type = p.attachments?.data?.[0]?.media_type ?? p.attachments?.data?.[0]?.type ?? "";
    const kind: PostKind = type.includes("video") || p.status_type === "added_video" ? "video" : type === "album" ? "carousel" : type === "photo" ? "image" : type === "link" || type === "share" ? "link" : p.full_picture ? "image" : "text";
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
      },
    };
  });

  return { profile: { name: page.name, url: page.link ?? null, picture: page.picture?.data?.url ?? null, followers }, days, posts, breakdowns: {} };
}

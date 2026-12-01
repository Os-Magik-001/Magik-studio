import "server-only";
import { ProviderError, call, form, num, providerUrl } from "./http";
import { addDays, dayIn } from "./time";
import type { AgeRow, DayMetrics, Found, LabelRow, PageRow, PostKind, QueryRow, ReadPost, Reading, SourceRow } from "./types";
import { PERIODS } from "./types";

// Google: one sign-in covers a website (Google Analytics), how a site shows in Google Search
// (Search Console) and a YouTube channel. Read-only access, kept with a refresh token.

export const googleConfigured = () => !!(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);

const SCOPE = {
  website: "https://www.googleapis.com/auth/analytics.readonly",
  search: "https://www.googleapis.com/auth/webmasters.readonly",
  youtube: "https://www.googleapis.com/auth/youtube.readonly",
  youtubeNumbers: "https://www.googleapis.com/auth/yt-analytics.readonly",
};

export type GoogleKeys = { refresh: string };

// How many days back a first reading goes, and a daily one (recent days still change).
const FIRST = 180;
const DAILY = 8;

export function googleAuthorizeUrl(redirectUri: string, state: string) {
  const query = new URLSearchParams({
    client_id: process.env.GOOGLE_CLIENT_ID ?? "",
    redirect_uri: redirectUri,
    response_type: "code",
    scope: ["openid", "email", ...Object.values(SCOPE)].join(" "),
    // A refresh token, every time: the numbers are read each day without the person there.
    access_type: "offline",
    prompt: "consent",
    include_granted_scopes: "true",
    state,
  });
  return providerUrl("accounts.google.com", `/o/oauth2/v2/auth?${query}`);
}

type Token = { access_token?: string; refresh_token?: string; scope?: string; error?: string; error_description?: string };

export async function googleExchange(code: string, redirectUri: string) {
  const { ok, body } = await call<Token>(
    providerUrl("oauth2.googleapis.com", "/token"),
    form({ code, client_id: process.env.GOOGLE_CLIENT_ID ?? "", client_secret: process.env.GOOGLE_CLIENT_SECRET ?? "", redirect_uri: redirectUri, grant_type: "authorization_code" }),
  );
  if (!ok || !body?.access_token) throw new ProviderError("Google didn't accept the sign-in. Try connecting again.");
  if (!body.refresh_token) throw new ProviderError("Google didn't give lasting access. Connect again and accept every permission it lists.");
  const me = await call<{ sub?: string; email?: string; name?: string }>(providerUrl("openidconnect.googleapis.com", "/v1/userinfo"), { headers: { authorization: `Bearer ${body.access_token}` } });
  if (!me.ok || !me.body?.sub) throw new ProviderError("Google didn't say which account signed in. Try connecting again.");
  return {
    externalId: me.body.sub,
    label: me.body.email ?? me.body.name ?? "Google account",
    keys: { refresh: body.refresh_token } satisfies GoogleKeys,
    scopes: (body.scope ?? "").split(/\s+/).filter(Boolean),
    access: body.access_token,
  };
}

// A fresh access token (they last an hour).
export async function googleAccess(keys: GoogleKeys): Promise<string> {
  const { ok, body } = await call<Token>(
    providerUrl("oauth2.googleapis.com", "/token"),
    form({ refresh_token: keys.refresh, client_id: process.env.GOOGLE_CLIENT_ID ?? "", client_secret: process.env.GOOGLE_CLIENT_SECRET ?? "", grant_type: "refresh_token" }),
  );
  if (ok && body?.access_token) return body.access_token;
  if (body?.error === "invalid_grant") throw new ProviderError("Google's access ended (it was removed, or it expired). Connect Google again.", { expired: true });
  throw new ProviderError("Google didn't answer. Try again in a few minutes.", { busy: true });
}

type GoogleError = { error?: { code?: number; message?: string; status?: string } };

async function g<T>(access: string, host: string, path: string, body?: unknown): Promise<T> {
  const res = await call<T & GoogleError>(providerUrl(host, path), {
    method: body ? "POST" : "GET",
    headers: { authorization: `Bearer ${access}`, ...(body ? { "content-type": "application/json" } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (res.ok) return res.body;
  const status = res.body?.error?.status ?? "";
  console.error("[analytics] google", host, path.split("?")[0], res.status, res.body?.error?.message ?? "");
  if (res.status === 401) throw new ProviderError("Google's access ended. Connect Google again.", { expired: true, status: 401 });
  if (res.status === 429 || status === "RESOURCE_EXHAUSTED") throw new ProviderError("Google asked us to slow down. The numbers will update later today.", { busy: true, status: res.status });
  if (res.status === 403) throw new ProviderError("Google didn't give access to this. Connect Google again and accept every permission, with an account that can see it.", { status: 403 });
  if (res.status >= 500) throw new ProviderError("Google didn't answer. Try again in a few minutes.", { busy: true, status: res.status });
  throw new ProviderError("Google couldn't give these numbers.", { status: res.status });
}

// ---------------------------------------------------------------- what the sign-in can see

type Summaries = { accountSummaries?: { displayName?: string; propertySummaries?: { property?: string; displayName?: string }[] }[]; nextPageToken?: string };
type Sites = { siteEntry?: { siteUrl?: string; permissionLevel?: string }[] };
type Channels = {
  items?: {
    id?: string;
    snippet?: { title?: string; customUrl?: string; thumbnails?: { default?: { url?: string }; medium?: { url?: string } } };
    statistics?: { subscriberCount?: string; hiddenSubscriberCount?: boolean };
    contentDetails?: { relatedPlaylists?: { uploads?: string } };
  }[];
};

export const siteName = (siteUrl: string) => siteUrl.replace(/^sc-domain:/, "").replace(/^https?:\/\//, "").replace(/\/$/, "");

// Every website, search site and channel the account can read. A part Google refuses (the
// person left a box unticked, or has none) is skipped and named in `missed`.
export async function googleDiscover(access: string, scopes: string[]): Promise<{ found: Found[]; missed: string[] }> {
  const found: Found[] = [];
  const missed: string[] = [];
  const has = (scope: string) => !scopes.length || scopes.includes(scope);

  const website = async () => {
    if (!has(SCOPE.website)) return void missed.push("websites");
    let token = "";
    for (let page = 0; page < 5; page++) {
      const data = await g<Summaries>(access, "analyticsadmin.googleapis.com", `/v1beta/accountSummaries?pageSize=200${token ? `&pageToken=${encodeURIComponent(token)}` : ""}`);
      for (const account of data.accountSummaries ?? []) {
        for (const p of account.propertySummaries ?? []) {
          const id = p.property?.split("/")[1];
          if (id) found.push({ kind: "website", externalId: id, name: p.displayName || `Property ${id}`, handle: account.displayName ?? null });
        }
      }
      token = data.nextPageToken ?? "";
      if (!token) break;
    }
  };
  const search = async () => {
    if (!has(SCOPE.search)) return void missed.push("Google Search");
    const data = await g<Sites>(access, "www.googleapis.com", "/webmasters/v3/sites");
    for (const site of data.siteEntry ?? []) {
      if (!site.siteUrl || site.permissionLevel === "siteUnverifiedUser") continue;
      found.push({ kind: "search", externalId: site.siteUrl, name: siteName(site.siteUrl), handle: site.siteUrl.startsWith("sc-domain:") ? "Whole domain" : site.siteUrl, url: site.siteUrl.startsWith("sc-domain:") ? `https://${siteName(site.siteUrl)}` : site.siteUrl });
    }
  };
  const youtube = async () => {
    if (!has(SCOPE.youtube) || !has(SCOPE.youtubeNumbers)) return void missed.push("YouTube");
    const data = await g<Channels>(access, "www.googleapis.com", "/youtube/v3/channels?part=snippet,statistics,contentDetails&mine=true&maxResults=50");
    for (const c of data.items ?? []) {
      if (!c.id) continue;
      found.push({
        kind: "youtube",
        externalId: c.id,
        name: c.snippet?.title ?? "YouTube channel",
        handle: c.snippet?.customUrl ?? null,
        url: c.snippet?.customUrl ? `https://www.youtube.com/${c.snippet.customUrl}` : `https://www.youtube.com/channel/${c.id}`,
        picture: c.snippet?.thumbnails?.medium?.url ?? c.snippet?.thumbnails?.default?.url ?? null,
        followers: c.statistics?.hiddenSubscriberCount ? null : num(c.statistics?.subscriberCount),
        details: { uploads: c.contentDetails?.relatedPlaylists?.uploads ?? null },
      });
    }
  };
  const tried = await Promise.allSettled([website(), search(), youtube()]);
  const names = ["websites", "Google Search", "YouTube"];
  tried.forEach((t, i) => {
    if (t.status !== "rejected") return;
    // Nothing works with an ended sign-in: say so instead of listing nothing.
    if (t.reason instanceof ProviderError && t.reason.expired) throw t.reason;
    if (!missed.includes(names[i])) missed.push(names[i]);
  });
  return { found, missed };
}

// ---------------------------------------------------------------- a website (Google Analytics)

type Report = { rows?: { dimensionValues?: { value?: string }[]; metricValues?: { value?: string }[] }[] };
type Batch = { reports?: Report[] };

const DAY_METRICS = ["sessions", "totalUsers", "newUsers", "screenPageViews", "engagedSessions", "keyEvents", "userEngagementDuration"];
const dayNames: (keyof DayMetrics)[] = ["sessions", "users", "new_users", "pageviews", "engaged_sessions", "conversions"];
const metrics = (names: string[]) => names.map((name) => ({ name }));
const period = (n: number) => ({ startDate: `${n}daysAgo`, endDate: "yesterday" });
const before = (n: number) => ({ startDate: `${2 * n}daysAgo`, endDate: `${n + 1}daysAgo` });
const top = (metric: string) => [{ metric: { metricName: metric }, desc: true }];

export async function readWebsite(access: string, propertyId: string, firstTime: boolean): Promise<Reading> {
  const span = firstTime ? FIRST : DAILY;
  const batch = (requests: unknown[]) => g<Batch>(access, "analyticsdata.googleapis.com", `/v1beta/properties/${encodeURIComponent(propertyId)}:batchRunReports`, { requests });
  const list = (n: number, dimension: string, names: string[], limit: number) => ({ dateRanges: [period(n)], dimensions: [{ name: dimension }], metrics: metrics(names), orderBys: top(names[0]), limit });

  const [property, streams, a, b, c, d] = await Promise.all([
    g<{ timeZone?: string; displayName?: string }>(access, "analyticsadmin.googleapis.com", `/v1beta/properties/${encodeURIComponent(propertyId)}`).catch(() => null),
    g<{ dataStreams?: { webStreamData?: { defaultUri?: string } }[] }>(access, "analyticsadmin.googleapis.com", `/v1beta/properties/${encodeURIComponent(propertyId)}/dataStreams`).catch(() => null),
    batch([
      ...PERIODS.map((n) => ({ dateRanges: [period(n), before(n)], metrics: metrics(DAY_METRICS) })),
      { dateRanges: [period(span)], dimensions: [{ name: "date" }], metrics: metrics(DAY_METRICS), limit: 1000 },
      { dateRanges: [period(span)], dimensions: [{ name: "date" }, { name: "sessionDefaultChannelGroup" }], metrics: metrics(["sessions"]), limit: 10000 },
    ]),
    batch([...PERIODS.map((n) => list(n, "pagePath", ["screenPageViews", "activeUsers", "userEngagementDuration"], 25)), list(7, "sessionSourceMedium", ["sessions", "totalUsers", "keyEvents"], 15), list(28, "sessionSourceMedium", ["sessions", "totalUsers", "keyEvents"], 15)]),
    batch([list(90, "sessionSourceMedium", ["sessions", "totalUsers", "keyEvents"], 15), ...PERIODS.map((n) => list(n, "country", ["sessions"], 10)), list(7, "deviceCategory", ["sessions"], 5)]),
    batch([list(28, "deviceCategory", ["sessions"], 5), list(90, "deviceCategory", ["sessions"], 5)]),
  ]);

  const values = (row: NonNullable<Report["rows"]>[number]) => (row.metricValues ?? []).map((v) => num(v.value));
  const dims = (row: NonNullable<Report["rows"]>[number]) => (row.dimensionValues ?? []).map((v) => v.value ?? "");
  const breakdowns: Record<string, unknown[]> = {};

  // Totals per period, with the period before (a report with two date ranges names each row's).
  PERIODS.forEach((n, i) => {
    const total = (which: string) => {
      const rows = a.reports?.[i]?.rows ?? [];
      const row = rows.find((r) => dims(r).includes(which)) ?? (which === "date_range_0" && rows.length === 1 && !dims(rows[0]).length ? rows[0] : undefined);
      const v = row ? values(row) : [];
      return { sessions: v[0] ?? 0, users: v[1] ?? 0, new_users: v[2] ?? 0, pageviews: v[3] ?? 0, engaged_sessions: v[4] ?? 0, conversions: v[5] ?? 0, seconds: v[6] ?? 0 };
    };
    breakdowns[`totals:${n}`] = [{ ...total("date_range_0"), before: total("date_range_1") }];
  });

  const byDay = new Map<string, DayMetrics>();
  const dayKey = (v: string) => `${v.slice(0, 4)}-${v.slice(4, 6)}-${v.slice(6, 8)}`;
  for (const row of a.reports?.[3]?.rows ?? []) {
    const v = values(row);
    const m: DayMetrics = {};
    dayNames.forEach((name, i) => ((m as Record<string, number>)[name] = v[i] ?? 0));
    byDay.set(dayKey(dims(row)[0]), m);
  }
  for (const row of a.reports?.[4]?.rows ?? []) {
    const [date, channel] = dims(row);
    const m = byDay.get(dayKey(date)) ?? {};
    (m.channels ??= {})[channel || "Other"] = values(row)[0] ?? 0;
    byDay.set(dayKey(date), m);
  }

  const pages = (r?: Report): PageRow[] => (r?.rows ?? []).map((row) => ({ label: dims(row)[0], views: values(row)[0] ?? 0, users: values(row)[1] ?? 0, seconds: values(row)[2] ?? 0 }));
  const sources = (r?: Report): SourceRow[] => (r?.rows ?? []).map((row) => ({ label: dims(row)[0], sessions: values(row)[0] ?? 0, users: values(row)[1] ?? 0, conversions: values(row)[2] ?? 0 }));
  const labels = (r?: Report): LabelRow[] => (r?.rows ?? []).map((row) => ({ label: dims(row)[0], value: values(row)[0] ?? 0 }));
  PERIODS.forEach((n, i) => (breakdowns[`pages:${n}`] = pages(b.reports?.[i])));
  breakdowns["sources:7"] = sources(b.reports?.[3]);
  breakdowns["sources:28"] = sources(b.reports?.[4]);
  breakdowns["sources:90"] = sources(c.reports?.[0]);
  PERIODS.forEach((n, i) => (breakdowns[`countries:${n}`] = labels(c.reports?.[i + 1])));
  breakdowns["devices:7"] = labels(c.reports?.[4]);
  breakdowns["devices:28"] = labels(d.reports?.[0]);
  breakdowns["devices:90"] = labels(d.reports?.[1]);

  const url = streams?.dataStreams?.map((s) => s.webStreamData?.defaultUri).find(Boolean) ?? null;
  return {
    profile: { timezone: property?.timeZone ?? null, ...(url ? { url } : {}), ...(property?.displayName ? { name: property.displayName } : {}) },
    days: [...byDay].map(([day, m]) => ({ day, metrics: m })),
    posts: [],
    breakdowns,
  };
}

// ---------------------------------------------------------------- a site in Google Search

type SearchRows = { rows?: { keys?: string[]; clicks?: number; impressions?: number; position?: number }[] };

export async function readSearch(access: string, siteUrl: string, firstTime: boolean): Promise<Reading> {
  // Search Console's days are Pacific days, and the last two or three arrive late.
  const end = dayIn(Date.now(), "America/Los_Angeles");
  const query = (body: Record<string, unknown>) => g<SearchRows>(access, "www.googleapis.com", `/webmasters/v3/sites/${encodeURIComponent(siteUrl)}/searchAnalytics/query`, { dataState: "all", ...body });
  const daily = await query({ startDate: addDays(end, -(firstTime ? FIRST : DAILY + 4)), endDate: end, dimensions: ["date"], rowLimit: 1000 });
  const days = (daily.rows ?? [])
    .filter((r) => r.keys?.[0])
    .map((r) => ({ day: r.keys![0], metrics: { clicks: num(r.clicks), impressions: num(r.impressions), position: Math.round(num(r.position) * 10) / 10 } satisfies DayMetrics }));
  // Lists cover the days that have arrived.
  const last = days.length ? days.map((d) => d.day).sort().at(-1)! : addDays(end, -3);
  const rows = (r: SearchRows): QueryRow[] => (r.rows ?? []).map((row) => ({ label: row.keys?.[0] ?? "", clicks: num(row.clicks), impressions: num(row.impressions), position: Math.round(num(row.position) * 10) / 10 }));
  const breakdowns: Record<string, unknown[]> = {};
  await Promise.all(
    PERIODS.flatMap((n) => [
      query({ startDate: addDays(last, -(n - 1)), endDate: last, dimensions: ["query"], rowLimit: 100 }).then((r) => (breakdowns[`queries:${n}`] = rows(r))),
      query({ startDate: addDays(last, -(n - 1)), endDate: last, dimensions: ["page"], rowLimit: 25 }).then((r) => (breakdowns[`search_pages:${n}`] = rows(r))),
    ]),
  );
  return { days, posts: [], breakdowns };
}

// ---------------------------------------------------------------- a YouTube channel

type Table = { columnHeaders?: { name?: string }[]; rows?: (string | number)[][] };
type Uploads = { items?: { contentDetails?: { videoId?: string } }[]; nextPageToken?: string };
type Videos = {
  items?: {
    id?: string;
    snippet?: { title?: string; publishedAt?: string; liveBroadcastContent?: string; thumbnails?: { medium?: { url?: string }; default?: { url?: string } } };
    statistics?: { viewCount?: string; likeCount?: string; commentCount?: string };
    contentDetails?: { duration?: string };
    liveStreamingDetails?: unknown;
  }[];
};

// "PT1M30S" in seconds.
export function isoSeconds(duration: string | undefined) {
  const m = duration?.match(/^P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?(?:(\d+(?:\.\d+)?)S)?$/);
  return m ? num(m[1]) * 86400 + num(m[2]) * 3600 + num(m[3]) * 60 + num(m[4]) : 0;
}

const COUNTRY = new Intl.DisplayNames(["en"], { type: "region" });
export const countryName = (code: string) => {
  try {
    return COUNTRY.of(code.toUpperCase()) ?? code;
  } catch {
    return code;
  }
};

export async function readYouTube(access: string, channelId: string, firstTime: boolean): Promise<Reading> {
  // YouTube's days are Pacific days.
  const end = dayIn(Date.now(), "America/Los_Angeles");
  const report = (params: Record<string, string>) => g<Table>(access, "youtubeanalytics.googleapis.com", `/v2/reports?${new URLSearchParams({ ids: `channel==${channelId}`, endDate: end, ...params })}`);
  const data = <T,>(path: string) => g<T>(access, "www.googleapis.com", `/youtube/v3/${path}`);
  const objects = (t: Table) => (t.rows ?? []).map((row) => Object.fromEntries((t.columnHeaders ?? []).map((h, i) => [h.name ?? String(i), row[i]])));

  const [channel, daily, ages, countries] = await Promise.all([
    data<Channels>(`channels?part=snippet,statistics,contentDetails&id=${encodeURIComponent(channelId)}`),
    report({ startDate: addDays(end, -(firstTime ? FIRST : DAILY)), metrics: "views,estimatedMinutesWatched,likes,comments,shares,subscribersGained,subscribersLost", dimensions: "day", sort: "day" }),
    report({ startDate: addDays(end, -90), metrics: "viewerPercentage", dimensions: "ageGroup,gender" }).catch(() => ({}) as Table),
    report({ startDate: addDays(end, -90), metrics: "views", dimensions: "country", sort: "-views", maxResults: "10" }).catch(() => ({}) as Table),
  ]);
  const c = channel.items?.[0];
  const followers = c?.statistics?.hiddenSubscriberCount ? null : num(c?.statistics?.subscriberCount);

  const days: { day: string; metrics: DayMetrics }[] = objects(daily).map((r) => ({
    day: String(r.day),
    metrics: {
      views: num(r.views),
      watch_minutes: num(r.estimatedMinutesWatched),
      likes: num(r.likes),
      comments: num(r.comments),
      shares: num(r.shares),
      interactions: num(r.likes) + num(r.comments) + num(r.shares),
      follows: num(r.subscribersGained) - num(r.subscribersLost),
    },
  }));
  // Subscribers each day, walked back from today's count: gained minus lost is exact.
  if (followers != null) {
    let running = followers;
    const at = days.find((d) => d.day === end);
    if (at) at.metrics.followers = running;
    else days.push({ day: end, metrics: { followers: running } });
    for (const d of [...days].sort((x, y) => y.day.localeCompare(x.day))) {
      if (d.day === end) {
        running -= d.metrics.follows ?? 0;
        continue;
      }
      d.metrics.followers = running;
      running -= d.metrics.follows ?? 0;
    }
  }

  // The latest uploads, their public counts, then how long people watch each.
  const uploads = c?.contentDetails?.relatedPlaylists?.uploads;
  const ids: string[] = [];
  let token = "";
  for (let page = 0; uploads && page < 2; page++) {
    const list = await data<Uploads>(`playlistItems?part=contentDetails&maxResults=50&playlistId=${encodeURIComponent(uploads)}${token ? `&pageToken=${encodeURIComponent(token)}` : ""}`);
    for (const item of list.items ?? []) if (item.contentDetails?.videoId) ids.push(item.contentDetails.videoId);
    token = list.nextPageToken ?? "";
    if (!token) break;
  }
  const posts: ReadPost[] = [];
  for (let i = 0; i < ids.length; i += 50) {
    const chunk = ids.slice(i, i + 50);
    const [videos, watched] = await Promise.all([
      data<Videos>(`videos?part=snippet,statistics,contentDetails,liveStreamingDetails&id=${chunk.join(",")}`),
      report({ startDate: "2005-02-14", metrics: "views,estimatedMinutesWatched,averageViewDuration,averageViewPercentage,shares,subscribersGained", dimensions: "video", filters: `video==${chunk.join(",")}`, maxResults: "200" }).catch(() => ({}) as Table),
    ]);
    const numbers = new Map(objects(watched).map((r) => [String(r.video), r]));
    for (const v of videos.items ?? []) {
      if (!v.id || !v.snippet?.publishedAt) continue;
      const seconds = isoSeconds(v.contentDetails?.duration);
      const n = numbers.get(v.id);
      const likes = num(v.statistics?.likeCount);
      const comments = num(v.statistics?.commentCount);
      const shares = num(n?.shares);
      // Shorts aren't marked as such: a minute or less is counted as one.
      const kind: PostKind = v.liveStreamingDetails ? "live" : seconds > 0 && seconds <= 60 ? "short" : "video";
      posts.push({
        externalId: v.id,
        kind,
        caption: v.snippet.title ?? null,
        url: kind === "short" ? `https://www.youtube.com/shorts/${v.id}` : `https://www.youtube.com/watch?v=${v.id}`,
        thumbnail: v.snippet.thumbnails?.medium?.url ?? v.snippet.thumbnails?.default?.url ?? null,
        postedAt: v.snippet.publishedAt,
        seconds: seconds || null,
        metrics: {
          views: num(v.statistics?.viewCount),
          likes,
          comments,
          shares,
          interactions: likes + comments + shares,
          ...(n ? { avg_watch_seconds: num(n.averageViewDuration), retention: Math.round(num(n.averageViewPercentage)) / 100, watch_minutes: num(n.estimatedMinutesWatched), follows: num(n.subscribersGained) } : {}),
        },
      });
    }
  }

  // Viewers by age and gender, in percent of views.
  const bands = new Map<string, AgeRow>();
  for (const r of objects(ages)) {
    const label = String(r.ageGroup).replace(/^age/, "").replace("65-", "65+");
    const row = bands.get(label) ?? { label, women: 0, men: 0, other: 0 };
    const share = num(r.viewerPercentage);
    if (r.gender === "female") row.women += share;
    else if (r.gender === "male") row.men += share;
    else row.other += share;
    bands.set(label, row);
  }
  return {
    profile: {
      name: c?.snippet?.title,
      handle: c?.snippet?.customUrl ?? null,
      picture: c?.snippet?.thumbnails?.medium?.url ?? c?.snippet?.thumbnails?.default?.url ?? null,
      followers,
    },
    days,
    posts,
    breakdowns: {
      ages: [...bands.values()].sort((x, y) => x.label.localeCompare(y.label)),
      countries: objects(countries).map((r) => ({ label: countryName(String(r.country)), value: num(r.views) }) satisfies LabelRow),
    },
  };
}

// A stand-in for Meta and Google, for local tests of the Analytics app only. It answers the
// calls the app makes, in the shapes their documentation gives (Graph API v27.0, GA4 Data API
// v1beta, Search Console v3, YouTube Data v3 and Analytics v2), with a few refusals the real
// services make, so the app's fallbacks run: a Page metric Meta no longer knows, a post field it
// refuses, a list of post metrics refused for carousels, a read that times out.
//
//   node scripts/analytics-stand-in.mjs 3210
//   then run the app with ANALYTICS_STAND_IN=http://127.0.0.1:3210 and any value for
//   META_APP_ID, META_APP_SECRET, GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET.
//
// "Connect with Facebook" and "Connect with Google" then come straight back signed in.
//   /__deny?on=1    the next sign-ins are refused, as when the person presses Cancel
//   /__expire?on=1  access has ended: Meta answers error 190, Google refuses to refresh
//   /__log          the calls received since the last look
// It proves the app's own logic, not that Meta and Google still answer this way: only a real
// account does that.
import http from "node:http";

const PORT = Number(process.argv[2] || 3210);
const log = [];
let deny = false;
let expire = false;

const hash = (s) => { let h = 2166136261; for (const c of String(s)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } h ^= h >>> 16; h = Math.imul(h, 2246822507); h ^= h >>> 13; h = Math.imul(h, 3266489909); h ^= h >>> 16; return (h >>> 0) / 4294967296; };
const day = (d) => new Date(d).toISOString().slice(0, 10);
const DAY = 86400000;
const json = (res, body, code = 200) => { res.writeHead(code, { "content-type": "application/json" }); res.end(JSON.stringify(body)); };
const metaError = (message, code = 100) => ({ error: { message, type: "OAuthException", code, fbtrace_id: "x" } });

// ---------------------------------------------------------------- Meta

const PAGES = [
  { id: "2001", name: "Patricia Beauté", ig: { id: "3001", username: "patricia.beaute", name: "Patricia Beauté", followers_count: 12480 }, followers: 4210 },
  { id: "2002", name: "Studio Nord", ig: null, followers: 860 },
  { id: "2003", name: "Maison Trois", ig: { id: "3003", username: "maison.trois", name: "Maison Trois", followers_count: 950 }, followers: 300 },
];
const igOf = (id) => PAGES.map((p) => p.ig).find((g) => g?.id === id);

function media(igId) {
  const out = [];
  const now = Date.now();
  for (let i = 0; i < 64; i++) {
    const r = hash(`${igId}-m-${i}`);
    const at = now - i * 2.2 * DAY - r * DAY;
    const d = new Date(at);
    d.setUTCHours(r < 0.3 ? 23 : 16, Math.floor(r * 50), 0, 0); // 6-7 pm or 11 am-noon in Montreal
    const type = r < 0.5 ? ["VIDEO", "REELS"] : r < 0.8 ? ["CAROUSEL_ALBUM", "FEED"] : ["IMAGE", "FEED"];
    out.push({ id: `${igId}9${String(i).padStart(3, "0")}`, caption: `Post ${i + 1}: ${["3 gestes pour une peau nette", "Avant / après", "Les coulisses du salon", "Votre question de la semaine"][i % 4]}`, media_type: type[0], media_product_type: type[1], permalink: `https://www.instagram.com/p/x${i}/`, ...(type[0] === "VIDEO" ? { thumbnail_url: "https://example.invalid/t.jpg" } : { media_url: "https://example.invalid/m.jpg" }), timestamp: d.toISOString().replace(".000Z", "+0000"), like_count: Math.round(200 + r * 900), comments_count: Math.round(5 + r * 40) });
  }
  return out;
}

function meta(path, q) {
  const parts = path.split("/").filter(Boolean);
  const [a, b] = parts;
  // Checking an App ID and secret: a secret of 32 zeros is the wrong one.
  if (a === "oauth" && b === "access_token" && q.get("grant_type") === "client_credentials") return q.get("client_secret") === "0".repeat(32) ? metaError("Error validating client secret.", 1) : { access_token: `${q.get("client_id")}|app-token`, token_type: "bearer" };
  if (a === "oauth" && b === "access_token") return q.get("grant_type") === "fb_exchange_token" ? { access_token: "meta-long", token_type: "bearer", expires_in: 5183944 } : q.get("code") ? { access_token: "meta-short", token_type: "bearer", expires_in: 3600 } : metaError("bad code");
  if (a === "me" && !b) return { id: "1001", name: "Patricia Tremblay" };
  if (a === "me" && b === "permissions") return { data: ["pages_show_list", "pages_read_engagement", "pages_read_user_content", "read_insights", "instagram_basic", "instagram_manage_insights", "business_management"].map((permission) => ({ permission, status: "granted" })) };
  if (a === "me" && b === "accounts") return { data: PAGES.map((p) => ({ id: p.id, name: p.name, access_token: `page-token-${p.id}`, link: `https://www.facebook.com/${p.id}`, followers_count: p.followers, fan_count: p.followers, picture: { data: { url: "https://example.invalid/p.jpg" } }, ...(p.ig ? { instagram_business_account: { ...p.ig, profile_picture_url: "https://example.invalid/ig.jpg" } } : {}) })), paging: { cursors: { before: "a", after: "b" } } };

  const ig = igOf(a);
  const page = PAGES.find((p) => p.id === a);
  if (ig && !b) return { id: ig.id, username: ig.username, name: ig.name, profile_picture_url: "https://example.invalid/ig.jpg", followers_count: ig.followers_count };
  if (ig && b === "media") {
    const all = media(ig.id);
    const after = Number(q.get("after") || 0);
    const limit = Number(q.get("limit") || 25);
    const slice = all.slice(after, after + limit);
    const more = after + limit < all.length;
    return { data: slice, paging: { cursors: { before: String(after), after: String(after + limit) }, ...(more ? { next: "https://graph.facebook.com/next" } : {}) } };
  }
  if (ig && b === "insights") {
    const metric = q.get("metric");
    if (metric === "follower_count") {
      const until = Number(q.get("until")) * 1000;
      return { data: [{ name: "follower_count", period: "day", title: "Follower Count", values: Array.from({ length: 29 }, (_, i) => ({ value: Math.round(8 + hash(`fc${ig.id}${i}`) * 30), end_time: new Date(until - (28 - i) * DAY).toISOString().slice(0, 11) + "08:00:00+0000" })) }] };
    }
    if (metric === "online_followers") {
      const until = Number(q.get("until")) * 1000;
      // Pacific hours: Montreal's 7 pm peak is 4 pm Pacific.
      return { data: [{ name: "online_followers", period: "lifetime", values: Array.from({ length: 28 }, (_, i) => ({ value: Object.fromEntries(Array.from({ length: 24 }, (_, h) => [String(h), Math.round(ig.followers_count * (0.05 + 0.2 * Math.exp(-((h - 16) ** 2) / 8) + 0.08 * Math.exp(-((h - 9) ** 2) / 4)))])), end_time: new Date(until - (27 - i) * DAY).toISOString().slice(0, 11) + "08:00:00+0000" })) }] };
    }
    if (metric === "follower_demographics") {
      if (q.get("timeframe") !== "this_month") return metaError("(#100) timeframe is not supported");
      const b = q.get("breakdown");
      const results = b === "age,gender" ? [["18-24", "F", 1400], ["18-24", "M", 500], ["25-34", "F", 4200], ["25-34", "M", 1300], ["35-44", "F", 2600], ["35-44", "M", 700], ["45-54", "F", 900], ["45-54", "M", 200], ["25-34", "U", 120]].map(([x, y, value]) => ({ dimension_values: [x, y], value }))
        : b === "city" ? [["Montreal, Quebec", 4300], ["Laval, Quebec", 1100], ["Quebec City, Quebec", 900], ["Toronto, Ontario", 500]].map(([x, value]) => ({ dimension_values: [x], value }))
        : [["CA", 9800], ["US", 1200], ["FR", 800]].map(([x, value]) => ({ dimension_values: [x], value }));
      return { data: [{ name: "follower_demographics", period: "lifetime", total_value: { breakdowns: [{ dimension_keys: b.split(","), results }] } }] };
    }
    // Daily totals.
    if (q.get("metric_type") !== "total_value") return metaError("(#100) metric_type must be total_value");
    const since = Number(q.get("since"));
    const r = hash(`${ig.id}-${since}`);
    const views = Math.round(ig.followers_count * (0.25 + r * 0.5));
    const values = { reach: Math.round(views * 0.62), views, accounts_engaged: Math.round(views * 0.03), total_interactions: Math.round(views * 0.045), likes: Math.round(views * 0.03), comments: Math.round(views * 0.003), shares: Math.round(views * 0.005), saves: Math.round(views * 0.007), profile_links_taps: Math.round(views * 0.001) };
    // The newest two days haven't arrived yet.
    if (Date.now() / 1000 - since < 2 * 86400) return { data: [] };
    return { data: metric.split(",").map((name) => ({ name, period: "day", title: name, total_value: { value: values[name] ?? 0 } })) };
  }
  if (page && !b) return { id: page.id, name: page.name, link: `https://www.facebook.com/${page.id}`, followers_count: page.followers, fan_count: page.followers, picture: { data: { url: "https://example.invalid/p.jpg" } } };
  if (page && b === "insights") {
    const metric = q.get("metric");
    // One name Meta no longer knows: the others must still come through.
    if (metric === "page_views_total") return metaError("(#100) The value must be a valid insights metric");
    const since = Number(q.get("since")) * 1000;
    const until = Number(q.get("until")) * 1000;
    const n = Math.round((until - since) / DAY);
    const base = { page_media_view: page.followers * 0.4, page_total_media_view_unique: page.followers * 0.25, page_follows: page.followers, page_daily_follows_unique: 6, page_daily_unfollows_unique: 2, page_post_engagements: page.followers * 0.02 }[metric] ?? 0;
    return { data: [{ name: metric, period: "day", values: Array.from({ length: n }, (_, i) => ({ value: metric === "page_follows" ? Math.round(base - (n - 1 - i) * 4) : Math.round(base * (0.6 + hash(`${metric}${page.id}${i}`) * 0.8)), end_time: new Date(until - (n - 1 - i) * DAY).toISOString().slice(0, 11) + "08:00:00+0000" })) }] };
  }
  if (page && b === "posts") {
    if ((q.get("fields") ?? "").includes("comments.summary")) return metaError("(#100) Tried accessing nonexisting field (comments)");
    return { data: Array.from({ length: 24 }, (_, i) => { const r = hash(`${page.id}-p-${i}`); return { id: `${page.id}_7${i}`, message: `Publication ${i + 1}`, created_time: new Date(Date.now() - i * 3.3 * DAY).toISOString().replace(".000Z", "+0000"), permalink_url: `https://www.facebook.com/${page.id}/posts/${i}`, full_picture: "https://example.invalid/f.jpg", status_type: r < 0.4 ? "added_video" : "added_photos", shares: { count: Math.round(r * 9) }, attachments: { data: [{ media_type: r < 0.4 ? "video" : "photo", type: r < 0.4 ? "video_inline" : "photo" }] }, reactions: { data: [], summary: { total_count: Math.round(20 + r * 80) } } }; }) };
  }
  // A media's or a post's numbers.
  if (b === "insights") {
    const metric = q.get("metric");
    if (a.includes("_")) return { data: metric.split(",").map((name) => ({ name, period: "lifetime", values: [{ value: Math.round(300 + hash(a + name) * 2000) }] })) };
    const owner = PAGES.map((p) => p.ig).find((g) => g && a.startsWith(g.id));
    if (!owner) return metaError("(#100) Unsupported get request");
    const m = media(owner.id).find((x) => x.id === a);
    const names = metric.split(",");
    if (m.media_type === "CAROUSEL_ALBUM" && names.includes("follows")) return metaError("(#100) The Media Insights API does not support the follows metric for this media product type.");
    const r = hash(a);
    const reel = m.media_product_type === "REELS";
    const evening = new Date(m.timestamp.replace("+0000", "Z")).getUTCHours() === 23;
    const views = Math.round(owner.followers_count * (reel ? 1.6 : 0.4) * (0.5 + r) * (evening ? 1.7 : 1));
    const values = { reach: Math.round(views * 0.8), views, likes: m.like_count, comments: m.comments_count, shares: Math.round(views * 0.006), saved: Math.round(views * (reel ? 0.004 : 0.02)), total_interactions: m.like_count + m.comments_count + Math.round(views * 0.02), follows: Math.round(views * 0.002), profile_visits: Math.round(views * 0.01), ig_reels_avg_watch_time: Math.round(3200 + r * 2500), ig_reels_video_view_total_time: Math.round(views * 4000) };
    return { data: names.map((name) => ({ name, period: "lifetime", values: [{ value: values[name] ?? 0 }], title: name, id: `${a}/insights/${name}/lifetime` })) };
  }
  return metaError(`(#100) Unsupported get request: ${path}`);
}

// ---------------------------------------------------------------- Google

const tz = "America/Toronto";
const todayIn = (zone) => new Intl.DateTimeFormat("en-CA", { timeZone: zone, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
const rel = (s) => { const t = todayIn(tz); const ms = Date.parse(`${t}T00:00:00Z`); if (s === "today") return t; if (s === "yesterday") return day(ms - DAY); const m = /^(\d+)daysAgo$/.exec(s); return m ? day(ms - Number(m[1]) * DAY) : s; };
const daysBetween = (from, to) => { const out = []; for (let t = Date.parse(`${from}T00:00:00Z`); t <= Date.parse(`${to}T00:00:00Z`); t += DAY) out.push(day(t)); return out; };
const CHANNELS = [["Organic Search", 0.4], ["Organic Social", 0.22], ["Direct", 0.2], ["Referral", 0.08], ["Email", 0.06], ["Unassigned", 0.04]];
const sessionsOn = (d) => Math.round(150 + hash(`s${d}`) * 120);

function gaReport(req) {
  const dims = (req.dimensions ?? []).map((d) => d.name);
  const names = (req.metrics ?? []).map((m) => m.name);
  const ranges = (req.dateRanges ?? []).map((r) => daysBetween(rel(r.startDate), rel(r.endDate)));
  const value = (name, sessions) => String(Math.round({ sessions, totalUsers: sessions * 0.82, newUsers: sessions * 0.6, screenPageViews: sessions * 2.2, engagedSessions: sessions * 0.57, keyEvents: sessions * 0.02, userEngagementDuration: sessions * 64, activeUsers: sessions * 0.8 }[name] ?? 0));
  if (!dims.length) return { rows: ranges.map((list, i) => { const s = list.reduce((t, d) => t + sessionsOn(d), 0); return { dimensionValues: ranges.length > 1 ? [{ value: `date_range_${i}` }] : [], metricValues: names.map((n) => ({ value: value(n, s) })) }; }) };
  if (dims[0] === "date" && dims.length === 1) return { rows: ranges[0].map((d) => ({ dimensionValues: [{ value: d.replaceAll("-", "") }], metricValues: names.map((n) => ({ value: value(n, sessionsOn(d)) })) })) };
  if (dims[0] === "date") return { rows: ranges[0].flatMap((d) => CHANNELS.map(([c, part]) => ({ dimensionValues: [{ value: d.replaceAll("-", "") }, { value: c }], metricValues: [{ value: String(Math.round(sessionsOn(d) * part)) }] }))) };
  const total = ranges[0].reduce((t, d) => t + sessionsOn(d), 0);
  const lists = {
    pagePath: [["/", 0.3], ["/services", 0.2], ["/tarifs", 0.14], ["/contact", 0.08], ["/blogue/routine-peau", 0.07]],
    sessionSourceMedium: [["google / organic", 0.39], ["instagram / social", 0.18], ["(direct) / (none)", 0.2], ["infolettre / email", 0.06], ["facebook / social", 0.04]],
    country: [["Canada", 0.8], ["United States", 0.1], ["France", 0.06]],
    deviceCategory: [["mobile", 0.7], ["desktop", 0.27], ["tablet", 0.03]],
  }[dims[0]] ?? [];
  return { rows: lists.slice(0, req.limit ?? 50).map(([label, part]) => ({ dimensionValues: [{ value: label }], metricValues: names.map((n) => ({ value: n === "keyEvents" && label.includes("email") ? String(Math.round(total * part * 0.09)) : value(n, total * part) })) })) };
}

function google(host, path, q, body) {
  // Checking a Client ID and secret: a secret that starts with "wrong" is the wrong one; a
  // right pair is told its code is no good.
  if (host === "oauth2.googleapis.com" && body.grant_type === "authorization_code" && body.code !== "g-code") return String(body.client_secret).startsWith("wrong") ? { error: "invalid_client", error_description: "The provided client secret is invalid." } : { error: "invalid_grant", error_description: "Malformed auth code." };
  if (host === "oauth2.googleapis.com") return body.grant_type === "refresh_token" ? (body.refresh_token === "g-refresh" ? { access_token: "g-access-2", expires_in: 3599, token_type: "Bearer" } : { error: "invalid_grant", error_description: "Token has been expired or revoked." }) : { access_token: "g-access", refresh_token: "g-refresh", expires_in: 3599, token_type: "Bearer", scope: "openid https://www.googleapis.com/auth/userinfo.email https://www.googleapis.com/auth/analytics.readonly https://www.googleapis.com/auth/webmasters.readonly https://www.googleapis.com/auth/youtube.readonly https://www.googleapis.com/auth/yt-analytics.readonly" };
  if (host === "openidconnect.googleapis.com") return { sub: "g-777", email: "patricia@example.com", name: "Patricia Tremblay" };
  if (host === "analyticsadmin.googleapis.com") {
    if (path.endsWith("/accountSummaries")) return { accountSummaries: [{ name: "accountSummaries/1", account: "accounts/1", displayName: "Patricia Beauté", propertySummaries: [{ property: "properties/4001", displayName: "patriciabeaute.ca", propertyType: "PROPERTY_TYPE_ORDINARY" }] }] };
    if (path.endsWith("/dataStreams")) return { dataStreams: [{ name: "properties/4001/dataStreams/1", type: "WEB_DATA_STREAM", webStreamData: { defaultUri: "https://patriciabeaute.ca", measurementId: "G-X" } }] };
    return { name: "properties/4001", displayName: "patriciabeaute.ca", timeZone: tz, currencyCode: "CAD" };
  }
  if (host === "analyticsdata.googleapis.com") return { reports: (body.requests ?? []).map(gaReport), kind: "analyticsData#batchRunReports" };
  if (host === "www.googleapis.com" && path.startsWith("/webmasters/v3/sites")) {
    if (path === "/webmasters/v3/sites") return { siteEntry: [{ siteUrl: "sc-domain:patriciabeaute.ca", permissionLevel: "siteOwner" }, { siteUrl: "https://old.example/", permissionLevel: "siteUnverifiedUser" }] };
    const dim = body.dimensions?.[0];
    const list = daysBetween(body.startDate, body.endDate).filter((d) => Date.parse(`${d}T00:00:00Z`) < Date.now() - 2.5 * DAY);
    if (dim === "date") return { rows: list.map((d) => { const imp = Math.round(900 + hash(`i${d}`) * 600); return { keys: [d], clicks: Math.round(imp * 0.03), impressions: imp, ctr: 0.03, position: 9 + hash(`p${d}`) * 3 }; }) };
    const imp = list.length * 1200;
    const rows = dim === "query" ? [["patricia beauté", 0.07, 0.4, 1.3], ["soin visage montréal", 0.16, 0.012, 8.6], ["prix facial montreal", 0.12, 0.009, 11.2], ["routine peau sensible", 0.1, 0.025, 6.1], ["salon esthétique laval", 0.05, 0.05, 3.9]] : [["https://patriciabeaute.ca/", 0.3, 0.05, 4.1], ["https://patriciabeaute.ca/tarifs", 0.2, 0.02, 8.9]];
    return { rows: rows.map(([k, part, ctr, position]) => ({ keys: [k], clicks: Math.round(imp * part * ctr), impressions: Math.round(imp * part), ctr, position })), responseAggregationType: "byProperty" };
  }
  if (host === "www.googleapis.com" && path.startsWith("/youtube/v3/")) {
    const what = path.split("/").pop();
    if (what === "channels") return { items: [{ id: "UCpatricia", snippet: { title: "Patricia Beauté", customUrl: "@patriciabeaute", thumbnails: { default: { url: "https://example.invalid/yt.jpg" }, medium: { url: "https://example.invalid/yt.jpg" } } }, statistics: { viewCount: "182000", subscriberCount: "2140", hiddenSubscriberCount: false, videoCount: "30" }, contentDetails: { relatedPlaylists: { uploads: "UUpatricia" } } }] };
    if (what === "playlistItems") return { items: Array.from({ length: 30 }, (_, i) => ({ contentDetails: { videoId: `vid${i}`, videoPublishedAt: new Date(Date.now() - i * 5 * DAY).toISOString() } })) };
    if (what === "videos") return { items: q.get("id").split(",").map((id) => { const i = Number(id.slice(3)); const r = hash(id); const short = i % 3 !== 0; return { id, snippet: { title: `Vidéo ${i + 1}`, publishedAt: new Date(Date.now() - i * 5 * DAY).toISOString(), thumbnails: { medium: { url: "https://example.invalid/v.jpg" } } }, statistics: { viewCount: String(Math.round(short ? 2000 + r * 9000 : 600 + r * 2500)), likeCount: String(Math.round(40 + r * 300)), commentCount: String(Math.round(r * 30)) }, contentDetails: { duration: short ? `PT${20 + Math.floor(r * 35)}S` : `PT${6 + Math.floor(r * 8)}M12S` } }; }) };
  }
  if (host === "youtubeanalytics.googleapis.com") {
    const dims = q.get("dimensions");
    const names = q.get("metrics").split(",");
    const head = (cols) => cols.map((name) => ({ name }));
    if (dims === "day") { const list = daysBetween(q.get("startDate"), q.get("endDate")); return { columnHeaders: head(["day", ...names]), rows: list.map((d) => { const v = Math.round(400 + hash(`y${d}`) * 900); return [d, ...names.map((n) => Math.round({ views: v, estimatedMinutesWatched: v * 0.9, likes: v * 0.03, comments: v * 0.003, shares: v * 0.004, subscribersGained: 5 + hash(`g${d}`) * 8, subscribersLost: hash(`l${d}`) * 3 }[n] ?? 0))]; }) }; }
    if (dims === "video") { const ids = /video==(.*)/.exec(q.get("filters"))[1].split(","); return { columnHeaders: head(["video", ...names]), rows: ids.map((id) => { const r = hash(id); return [id, ...names.map((n) => ({ views: Math.round(1000 + r * 5000), estimatedMinutesWatched: Math.round(500 + r * 900), averageViewDuration: Math.round(14 + r * 60), averageViewPercentage: Math.round((24 + r * 40) * 10) / 10, shares: Math.round(r * 30), subscribersGained: Math.round(r * 12) }[n] ?? 0))]; }) }; }
    if (dims === "ageGroup,gender") return { columnHeaders: head(["ageGroup", "gender", "viewerPercentage"]), rows: [["age18-24", "female", 12.1], ["age18-24", "male", 4.2], ["age25-34", "female", 36.4], ["age25-34", "male", 9.9], ["age35-44", "female", 21.0], ["age35-44", "male", 6.1], ["age65-", "female", 1.2]] };
    if (dims === "country") return { columnHeaders: head(["country", "views"]), rows: [["CA", 31200], ["US", 5400], ["FR", 3100]] };
  }
  return { error: { code: 404, message: `stand-in: ${host}${path}`, status: "NOT_FOUND" } };
}

// ---------------------------------------------------------------- the server

http.createServer(async (req, res) => {
  let raw = "";
  for await (const c of req) raw += c;
  const url = new URL(req.url, `http://127.0.0.1:${PORT}`);
  const [, host, ...rest] = url.pathname.split("/");
  const path = `/${rest.join("/")}`;
  const q = url.searchParams;
  log.push(`${req.method} ${host}${path.replace(/\d{5,}/g, "#")}${q.get("metric") ? ` metric=${q.get("metric").slice(0, 40)}` : ""}`);
  if (host === "__log") return json(res, log.splice(0));
  if (host === "__deny") { deny = q.get("on") === "1"; return json(res, { deny }); }
  if (host === "__expire") { expire = q.get("on") === "1"; return json(res, { expire }); }
  // Access that has ended: Meta answers 190, Google refuses to refresh.
  if (expire && host === "graph.facebook.com") return json(res, { error: { message: "Error validating access token: The session has been invalidated because the user changed their password.", type: "OAuthException", code: 190, error_subcode: 460 } }, 400);
  if (expire && host === "oauth2.googleapis.com") return json(res, { error: "invalid_grant", error_description: "Token has been expired or revoked." }, 400);

  // The sign-in pages: straight back with a code, or with a refusal.
  if ((host === "www.facebook.com" && path.endsWith("/dialog/oauth")) || (host === "accounts.google.com" && path.endsWith("/auth"))) {
    const back = new URL(q.get("redirect_uri"));
    back.searchParams.set("state", q.get("state"));
    if (deny) back.searchParams.set("error", "access_denied");
    else back.searchParams.set("code", host.includes("facebook") ? "meta-code" : "g-code");
    res.writeHead(302, { location: back.toString() });
    return res.end();
  }
  if (host === "graph.facebook.com") {
    // The first part of the path is the API version.
    const inner = (/^v\d/.test(rest[0] ?? "") ? rest.slice(1) : rest).join("/");
    if (req.method === "POST" && !inner) {
      const form = new URLSearchParams(raw);
      const items = JSON.parse(form.get("batch"));
      return json(res, items.map((item) => {
        // Now and then Meta times one out.
        if (item.relative_url.includes("9007/insights") && item.relative_url.includes("ig_reels")) return null;
        const u = new URL(item.relative_url, "http://x/");
        const body = meta(u.pathname, u.searchParams);
        return { code: body.error ? 400 : 200, body: JSON.stringify(body) };
      }));
    }
    const body = meta(`/${inner}`, q);
    return json(res, body, body.error ? 400 : 200);
  }
  let body = {};
  try { body = (req.headers["content-type"] ?? "").includes("json") ? JSON.parse(raw || "{}") : Object.fromEntries(new URLSearchParams(raw)); } catch {}
  const out = google(host, path, q, body);
  return json(res, out, out.error ? (out.error === "invalid_client" ? 401 : typeof out.error === "string" ? 400 : (out.error.code ?? 400)) : 200);
}).listen(PORT, "127.0.0.1", () => console.log(`stand-in on :${PORT}`));

// A stand-in for Meta and Google, for local tests of the Analytics app only. It answers the
// calls the app makes, in the shapes their documentation gives (Graph API v27.0, GA4 Data API
// v1beta, Search Console v3, YouTube Data v3 and Analytics v2), with a few refusals the real
// services make, so the app's fallbacks run: a Page metric Meta no longer knows, a post field it
// refuses, a list of post metrics refused for carousels, a day name refused for one account,
// posts from before an account became a professional one, a read that times out.
//
//   node scripts/analytics-stand-in.mjs 3210
//   then run the app with ANALYTICS_STAND_IN=http://127.0.0.1:3210 and any value for
//   META_APP_ID, META_APP_SECRET, GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET.
//
// "Connect with Facebook" and "Connect with Google" then come straight back signed in.
//   /__deny?on=1    the next sign-ins are refused, as when the person presses Cancel
//   /__expire?on=1  access has ended: Meta answers error 190, Google refuses to refresh
//   /__small?on=1   the Instagram accounts answer as accounts under 100 followers do
//   /__noextra?on=1  the skip rate and the reposts are refused, as for an account without them
//   /__useronly?on=1  Instagram numbers are refused to a Page's key: only the person's own gets them
//   /__calendaroff?on=1  the Google Calendar API is turned off in the studio's Google project
//   /__calendar     what the Google calendars hold now (the studio's copy, the person's own)
//   /__log          the calls received since the last look (a batch's reads are listed under it)
// Lead ads (CRM > Meta ads) too: Patricia Beauté's forms hold a dozen leads of the last weeks, from
// three ads whose costs the ad account gives. Permissions follow what the sign-in asked for.
//   /__lead          a new lead arrives now on the first form (?email=... to send a known person)
//   /__noleads?on=1  the sign-in is not given the lead permissions
// Google Calendar (Settings > Calendar) is answered too: one calendar made by the app, and a
// person's own events in "primary".
// Twilio (CRM > Phone) is answered too: any AC… account with the Auth Token "0" x 32 exists, owns
// two numbers, and keeps the keys, apps and number settings the app makes.
//   /__twilio        what that account holds now
//   /__trial?on=1    it is a trial account
//   /__nonumber?on=1 it owns no number yet
// Texts too: what the app sends is kept; +15145550000 is a landline (21614) and a number ending in
// 9999 answered STOP (21610). The stand-in plays the phone company back to the app, signed:
//   /__texts                          what the app sent
//   /__reply?from=+1...&body=...      someone texts the number (to the number's SmsUrl); &sid= to bring one twice
//   /__went?sid=SM...&status=...      how a sent text went (to its StatusCallback); &code=30006
// Recorded calls: a recording of the call is played back (a 3-second tone, with ranges). The app's
// transcription and recording callbacks are played by the test itself, signed the same way.
// Zoho CRM (CRM > Zoho), any region: a client ID "1000.…" with any secret not starting "wrong"
// exists; the sign-in comes straight back; deals have five stages.
//   /__zoho                  what the app wrote to Zoho
//   /__zohomandatory?on=1    deals ask for a field the CRM doesn't give (Lead_Source)
//   /__zohostale?on=1        the next call finds its pass expired (401), once
// Microsoft 365 (CRM > Emails): any tenant but …0bad exists, a secret starting "wrong" is refused.
// Each person signs in with the address of their login_hint; their mailbox is kept here.
//   /__mail?to=...&from=...&subject=...&body=...   an email arrives in "to"'s mailbox
//   /__mailbox?who=...                             what a mailbox holds
//   /__msexpire?on=1                               the mailboxes' sign-ins have ended
//   /__msconsent?on=1                              sign-ins ask for an administrator's consent
// The Claude API (ANTHROPIC_BASE_URL=http://127.0.0.1:3210/api.anthropic.com): a call summary, and
// a logo (a croissant moon: a rough one first, a better one once it is shown its picture).
//   /__claude                the last request, with its pictures left out
//   /__sheet                 the last picture it was shown
//   /__say?text=...          what it writes for the text agent (empty: a good text)
// Google Drive (footage): any service account key signs in; it holds what the test puts there.
//   POST /__drive            {"<id>": {"name": "Vidéo 1", "in": "<folder id>", "folder": true}, ...}; a
//                            file has "size" (and "mime", video/mp4 unless given). GET shows it.
// Trial reels (posting to Instagram): scripts/stand-in-trials.mjs, which says what it can be told.
// Stripe (Onboarding > Payments): scripts/stand-in-stripe.mjs, which says what it can be told.
// It proves the app's own logic, not that Meta and Google still answer this way: only a real
// account does that.
import { createHmac } from "node:crypto";
import { readFileSync } from "node:fs";
import http from "node:http";
import { deflateSync, crc32 } from "node:zlib";
import { stripeCall, stripeControl, stripePage } from "./stand-in-stripe.mjs";
import { noPublish, trialsCall, trialsControl } from "./stand-in-trials.mjs";

const PORT = Number(process.argv[2] || 3210);
const log = [];
let deny = false;
let expire = false;
let small = false;
let userOnly = false;
let noExtra = false;
let calendarOff = false;
let noLeads = false;
// What the last Meta sign-in asked for: the permissions it is given.
let metaScope = "";
// Whether a sign-in has asked to publish (trial reels).
let asksPublish = false;
// What the last sign-in asked for: Google gives back what was granted.
let lastScope = "";

const hash = (s) => { let h = 2166136261; for (const c of String(s)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } h ^= h >>> 16; h = Math.imul(h, 2246822507); h ^= h >>> 13; h = Math.imul(h, 3266489909); h ^= h >>> 16; return (h >>> 0) / 4294967296; };
const day = (d) => new Date(d).toISOString().slice(0, 10);
const DAY = 86400000;
const json = (res, body, code = 200) => { res.writeHead(code, { "content-type": "application/json" }); res.end(JSON.stringify(body)); };
const metaError = (message, code = 100, subcode) => ({ error: { message, type: "OAuthException", code, ...(subcode ? { error_subcode: subcode } : {}), fbtrace_id: "x" } });
// Meta's days start at midnight Pacific: the instants of those midnights from `from` to `to`.
const pacificHour = new Intl.DateTimeFormat("en-US", { timeZone: "America/Los_Angeles", hour: "2-digit", hourCycle: "h23" });
const pacificMidnights = (from, to) => { const out = []; for (let t = Math.ceil(from / 3600000) * 3600000; t <= to; t += 3600000) if (Number(pacificHour.format(t)) % 24 === 0) out.push(t); return out; };
const stamp = (ms) => new Date(ms).toISOString().replace(".000Z", "+0000");

// ---------------------------------------------------------------- pictures

// A drawn picture (a PNG): two hills and a sun, in colours of its own. Meta's links stop working
// after a few days: an address with "ended" in it answers 403, as they do.
const pictures = new Map();
function picture(seed, w = 360, h = 640) {
  if (pictures.has(seed)) return pictures.get(seed);
  const hue = (k) => { const x = hash(`${seed}-${k}`) * 6; const f = (n) => { const v = (n + x) % 6; return Math.max(0, Math.min(1, v < 1 ? v : v < 3 ? 1 : v < 4 ? 4 - v : 0)); }; return [f(5), f(3), f(1)]; };
  const [a, b, c] = [hue("a"), hue("b"), hue("c")];
  const sun = [0.25 + hash(`${seed}x`) * 0.5, 0.2 + hash(`${seed}y`) * 0.25, 0.1 + hash(`${seed}r`) * 0.12];
  const raw = Buffer.alloc(h * (1 + w * 3));
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const [u, v] = [x / w, y / h];
    let rgb = a.map((p, i) => 0.12 + 0.6 * (p * (1 - v) + b[i] * v));
    if (Math.hypot(u - sun[0], (v - sun[1]) * (h / w)) < sun[2]) rgb = [0.98, 0.93, 0.82];
    if (v > 0.62 + 0.08 * Math.sin(u * 5 + sun[0] * 9)) rgb = c.map((p) => 0.08 + 0.42 * p);
    if (v > 0.8 + 0.05 * Math.sin(u * 7 + sun[1] * 20)) rgb = c.map((p) => 0.04 + 0.2 * p);
    const at = y * (1 + w * 3) + 1 + x * 3;
    for (let i = 0; i < 3; i++) raw[at + i] = Math.round(rgb[i] * 255);
  }
  const chunk = (type, data) => { const out = Buffer.alloc(12 + data.length); out.writeUInt32BE(data.length, 0); out.write(type, 4, "latin1"); data.copy(out, 8); out.writeUInt32BE(crc32(out.subarray(4, 8 + data.length)), 8 + data.length); return out; };
  const head = Buffer.alloc(13);
  head.writeUInt32BE(w, 0);
  head.writeUInt32BE(h, 4);
  head.set([8, 2, 0, 0, 0], 8);
  const png = Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", head), chunk("IDAT", deflateSync(raw)), chunk("IEND", Buffer.alloc(0))]);
  pictures.set(seed, png);
  return png;
}
const pic = (id) => `http://127.0.0.1:${PORT}/__pic/${id}.png`;
const endedPic = (id) => `http://127.0.0.1:${PORT}/__pic/ended-${id}.png`;

// ---------------------------------------------------------------- Meta

const PAGES = [
  { id: "2001", name: "Patricia Beauté", ig: { id: "3001", username: "patricia.beaute", name: "Patricia Beauté", followers_count: 12480 }, followers: 4210 },
  { id: "2002", name: "Studio Nord", ig: null, followers: 860 },
  { id: "2003", name: "Maison Trois", ig: { id: "3003", username: "maison.trois", name: "Maison Trois", followers_count: 950 }, followers: 300 },
];
const igOf = (id) => PAGES.map((p) => p.ig).find((g) => g?.id === id);

// Lead ads: two forms on the first Page (one never used), three ads.
const FORMS = [
  { id: "7001", page: "2001", name: "Scan corporel gratuit", status: "ACTIVE", locale: "fr_CA", questions: [{ key: "full_name", label: "Nom complet" }, { key: "email", label: "Courriel" }, { key: "phone_number", label: "Téléphone" }, { key: "quel_est_votre_objectif?", label: "Quel est votre objectif ?" }] },
  { id: "7002", page: "2001", name: "Ancien formulaire", status: "ARCHIVED", locale: "fr_CA", questions: [] },
];
const ADS = [
  { id: "6001", name: "Avant / après", adset: "Femmes 30-55", campaign: "Leads décembre", campaignId: "5101" },
  { id: "6002", name: "Témoignage Julie", adset: "Femmes 30-55", campaign: "Leads décembre", campaignId: "5101" },
  { id: "6003", name: "Promo hiver", adset: "Large", campaign: "Promo hiver", campaignId: "5102" },
];
const NAMES = ["Camille Tremblay", "Julie Gagnon", "Marc Roy", "Sophie Côté", "Luc Bouchard", "Nadia Morin", "Éric Lavoie", "Chloé Fortin", "Simon Gauthier", "Isabelle Pelletier", "Karine Bélanger", "Hugo Lévesque"];
const GOALS = ["perdre_du_poids", "prendre_du_muscle", "suivre_mes_progrès"];
const leadsStore = NAMES.map((name, i) => ({
  id: String(900000000000 + i),
  form: "7001",
  created: Date.now() - (i * 1.6 + 0.2) * DAY,
  name,
  email: i === 9 ? null : `${name.split(" ")[0].toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "")}@exemple.ca`,
  phone: i === 9 ? null : `+1514555${String(1000 + i).slice(-4)}`,
  ad: ADS[i % 3],
  platform: i % 2 ? "ig" : "fb",
}));
// The same person sends the form twice.
leadsStore.push({ id: "900000000100", form: "7001", created: Date.now() - 0.1 * DAY, name: "Camille Tremblay", email: "camille@exemple.ca", phone: "+15145551000", ad: ADS[1], platform: "ig" });
const leadBody = (l) => ({
  id: l.id,
  created_time: stamp(l.created),
  field_data: [{ name: "full_name", values: [l.name] }, ...(l.email ? [{ name: "email", values: [l.email] }] : []), ...(l.phone ? [{ name: "phone_number", values: [l.phone] }] : []), { name: "quel_est_votre_objectif?", values: [GOALS[Number(l.id.slice(-1)) % 3]] }],
  ad_id: l.ad.id, ad_name: l.ad.name, adset_name: l.ad.adset, campaign_id: l.ad.campaignId, campaign_name: l.ad.campaign, form_id: l.form, platform: l.platform, is_organic: false,
});
const LEAD_PERMS = ["leads_retrieval", "pages_manage_ads", "ads_read", "ads_management", "pages_show_list", "pages_read_engagement", "business_management"];
const leadsAllowed = () => !noLeads && metaScope.includes("leads_retrieval");

function media(igId) {
  const out = [];
  const now = Date.now();
  for (let i = 0; i < 64; i++) {
    const r = hash(`${igId}-m-${i}`);
    const at = now - i * 2.2 * DAY - r * DAY;
    const d = new Date(at);
    d.setUTCHours(r < 0.3 ? 23 : 16, Math.floor(r * 50), 0, 0); // 6-7 pm or 11 am-noon in Montreal
    const type = r < 0.5 ? ["VIDEO", "REELS"] : r < 0.8 ? ["CAROUSEL_ALBUM", "FEED"] : ["IMAGE", "FEED"];
    const id = `${igId}9${String(i).padStart(3, "0")}`;
    // One link in nine has ended by the time it is read: asked for again, Meta gives a new one.
    const link = i % 9 === 4 ? endedPic(id) : pic(id);
    out.push({ id, caption: `Post ${i + 1}: ${["3 gestes pour une peau nette", "Avant / après", "Les coulisses du salon", "Votre question de la semaine"][i % 4]}`, media_type: type[0], media_product_type: type[1], permalink: `https://www.instagram.com/p/x${i}/`, ...(type[0] === "VIDEO" ? { thumbnail_url: link } : { media_url: link }), timestamp: d.toISOString().replace(".000Z", "+0000"), like_count: Math.round(200 + r * 900), comments_count: Math.round(5 + r * 40) });
  }
  return out;
}

function meta(path, q, token = "") {
  const parts = path.split("/").filter(Boolean);
  const [a, b] = parts;
  // Checking an App ID and secret: a secret of 32 zeros is the wrong one.
  if (a === "oauth" && b === "access_token" && q.get("grant_type") === "client_credentials") return q.get("client_secret") === "0".repeat(32) ? metaError("Error validating client secret.", 1) : { access_token: `${q.get("client_id")}|app-token`, token_type: "bearer" };
  if (a === "oauth" && b === "access_token") return q.get("grant_type") === "fb_exchange_token" ? { access_token: "meta-long", token_type: "bearer", expires_in: 5183944 } : q.get("code") ? { access_token: "meta-short", token_type: "bearer", expires_in: 3600 } : metaError("bad code");
  if (a === "me" && !b) return { id: "1001", name: "Patricia Tremblay" };
  if (a === "me" && b === "permissions") return { data: [...new Set(["pages_show_list", "pages_read_engagement", "pages_read_user_content", "read_insights", "instagram_basic", "instagram_manage_insights", "business_management", ...(leadsAllowed() ? LEAD_PERMS : []), ...(asksPublish && !noPublish ? ["instagram_content_publish"] : [])])].map((permission) => ({ permission, status: "granted" })) };
  // Lead ads.
  if (a === "me" && b === "adaccounts") return leadsAllowed() ? { data: [{ id: "act_5001", account_status: 1 }, { id: "act_5999", account_status: 1 }] } : metaError("(#200) Requires ads_read permission", 200);
  if (a === "act_5001" && b === "insights") {
    if (q.get("level") !== "ad") return metaError("(#100) level must be ad");
    // Month by month: a row per ad and calendar month, cut to the range asked.
    if (q.get("time_increment") === "monthly") {
      const { since, until } = JSON.parse(q.get("time_range") ?? "{}");
      if (!since || !until || until > new Date().toISOString().slice(0, 10)) return metaError("(#100) time_range isn't valid");
      const months = [];
      for (let d = new Date(`${since}T00:00:00Z`); d.toISOString().slice(0, 10) <= until; d = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1))) months.push(d.toISOString().slice(0, 10));
      const base = [[160, 8], [120, 5], [380, 4]];
      return { data: ADS.flatMap((ad, i) => months.map((start, k) => { const f = 0.7 + 0.15 * k; const spend = Math.round(base[i][0] * f * 100) / 100; return { date_start: start, date_stop: until, ad_id: ad.id, ad_name: ad.name, adset_name: ad.adset, campaign_id: ad.campaignId, campaign_name: ad.campaign, impressions: String(Math.round(spend * 90)), clicks: String(Math.round(spend * 1.4)), account_currency: "CAD", spend: String(spend), actions: [{ action_type: "link_click", value: "50" }, { action_type: "onsite_conversion.lead_grouped", value: String(Math.round(base[i][1] * f)) }] }; })) };
    }
    const week = q.get("date_preset") === "last_7d";
    const rows = [
      { ad: ADS[0], spend: week ? 42.5 : 160, leads: week ? 3 : 8 },
      { ad: ADS[1], spend: week ? 35 : 120, leads: week ? 2 : 5 },
      { ad: ADS[2], spend: week ? 95 : 380, leads: week ? 0 : 4 },
    ];
    return { data: rows.map((r) => ({ ad_id: r.ad.id, ...(week ? {} : { ad_name: r.ad.name, adset_name: r.ad.adset, campaign_id: r.ad.campaignId, campaign_name: r.ad.campaign, impressions: String(Math.round(r.spend * 90)), clicks: String(Math.round(r.spend * 1.4)), account_currency: "CAD" }), spend: String(r.spend), actions: [{ action_type: "link_click", value: "50" }, { action_type: "onsite_conversion.lead_grouped", value: String(r.leads) }] })) };
  }
  // Another client's account: nothing to do with these forms.
  if (a === "act_5999" && b === "insights") return { data: [{ ad_id: "6999", ad_name: "Autre client", spend: "999", actions: [] }] };
  if (!a && q.get("ids")) return Object.fromEntries(q.get("ids").split(",").map((id) => [id, { id, effective_status: id === "6003" ? "ACTIVE" : id === "6002" ? "PAUSED" : "ACTIVE" }]));
  if (a === "me" && b === "accounts") return { data: PAGES.map((p) => ({ id: p.id, name: p.name, access_token: `page-token-${p.id}`, link: `https://www.facebook.com/${p.id}`, followers_count: p.followers, fan_count: p.followers, picture: { data: { url: pic(`face${p.id}`) } }, ...(p.ig ? { instagram_business_account: { ...p.ig, profile_picture_url: pic(`face${p.ig.id}`) } } : {}) })), paging: { cursors: { before: "a", after: "b" } } };

  const ig = igOf(a);
  const page = PAGES.find((p) => p.id === a);
  // Another account looked up by its handle: business accounts answer, "perso" ones don't.
  const asked = ig && !b && /^business_discovery\.username\(([a-z0-9._]+)\)/.exec(q.get("fields") ?? "")?.[1];
  if (asked) return asked.includes("perso") ? { error: { message: "Invalid user id", type: "OAuthException", code: 110, error_subcode: 2207013 } } : { id: ig.id, business_discovery: { id: `17${asked.length}`, username: asked, name: asked, followers_count: 1200, profile_picture_url: pic(`face${asked}`) } };
  if (ig && !b) return { id: ig.id, username: ig.username, name: ig.name, profile_picture_url: pic(`face${ig.id}`), followers_count: ig.followers_count };
  // One post, asked again for its picture.
  const again = !b && PAGES.map((p) => p.ig).find((g) => g && a?.startsWith(`${g.id}9`));
  const one = again && media(again.id).find((m) => m.id === a);
  if (one) return { id: a, media_type: one.media_type, ...(one.media_type === "VIDEO" ? { thumbnail_url: pic(a) } : { media_url: pic(a) }) };
  if (ig && b === "media") {
    const all = media(ig.id);
    const after = Number(q.get("after") || 0);
    const limit = Number(q.get("limit") || 25);
    const slice = all.slice(after, after + limit);
    const more = after + limit < all.length;
    return { data: slice, paging: { cursors: { before: String(after), after: String(after + limit) }, ...(more ? { next: "https://graph.facebook.com/next" } : {}) } };
  }
  // What Meta's reference pages say: these reads are made with the person's own key.
  const refusedKey = userOnly && token.startsWith("page-token-") ? metaError("(#10) Application does not have permission for this action", 10) : null;
  if (ig && b === "insights") {
    if (refusedKey) return refusedKey;
    const metric = q.get("metric") ?? "";
    const now = Date.now();
    // No dates: the last 24 hours.
    const until = Number(q.get("until")) * 1000 || now;
    const since = Number(q.get("since")) * 1000 || until - DAY;
    // A read covers the days that start inside its span, both ends counted. Each closes at the next midnight.
    const starts = pacificMidnights(since, until);
    const closes = (s) => pacificMidnights(s + 1, s + 26 * 3600000)[0];
    if (metric === "follower_count" || metric === "online_followers") {
      if (small) return metaError(`(#100) (${metric}) is not available for accounts with fewer than 100 followers`);
      if (until - since > 30 * DAY) return metaError("(#100) There cannot be more than 30 days (2592000 s) between since and until");
      if (starts.some((s) => closes(s) > now) || now - since > 30 * DAY) return metaError(`(#100) (${metric}) metric only supports querying data for the last 30 days excluding the current day`);
      if (metric === "follower_count") return { data: [{ name: "follower_count", period: "day", title: "Follower Count", values: starts.map((s) => ({ value: Math.round(8 + hash(`fc${ig.id}${s}`) * 30), end_time: stamp(closes(s)) })) }] };
      // The hours are those of Meta's own day: Montreal's 7 pm peak is 4 pm Pacific.
      return { data: [{ name: "online_followers", period: "lifetime", values: starts.map((s) => ({ value: Object.fromEntries(Array.from({ length: 24 }, (_, h) => [String(h), Math.round(ig.followers_count * (0.05 + 0.2 * Math.exp(-((h - 16) ** 2) / 8) + 0.08 * Math.exp(-((h - 9) ** 2) / 4)))])), end_time: stamp(closes(s)) })) }] };
    }
    if (metric === "follower_demographics") {
      if (!["this_month", "this_week"].includes(q.get("timeframe"))) return metaError("(#100) timeframe is not supported");
      if (q.get("metric_type") !== "total_value" || q.get("period") !== "lifetime") return metaError("(#100) follower_demographics is a lifetime total_value");
      // Under 100 followers there is no list.
      if (small) return { data: [] };
      const b = q.get("breakdown") ?? "";
      const results = b === "age,gender" ? [["18-24", "F", 1400], ["18-24", "M", 500], ["25-34", "F", 4200], ["25-34", "M", 1300], ["35-44", "F", 2600], ["35-44", "M", 700], ["45-54", "F", 900], ["45-54", "M", 200], ["25-34", "U", 120]].map(([x, y, value]) => ({ dimension_values: [x, y], value }))
        : b === "city" ? [["Montreal, Quebec", 4300], ["Laval, Quebec", 1100], ["Quebec City, Quebec", 900], ["Toronto, Ontario", 500]].map(([x, value]) => ({ dimension_values: [x], value }))
        : [["CA", 9800], ["US", 1200], ["FR", 800]].map(([x, value]) => ({ dimension_values: [x], value }));
      // Meta's example puts the timeframe first, as a column of its own; other readers of this
      // API get the breakdown's columns alone. One account answers each way.
      const framed = ig.id === "3001";
      return { data: [{ name: "follower_demographics", period: "lifetime", title: "Follower demographics", total_value: { breakdowns: [{ dimension_keys: [...(framed ? ["timeframe"] : []), ...b.split(",")], results: results.map((r) => ({ dimension_values: [...(framed ? ["THIS_MONTH"] : []), ...r.dimension_values], value: r.value })) }] }, id: `${ig.id}/insights/follower_demographics/lifetime` }] };
    }
    const SHARE = { reach: 0.62, views: 1, accounts_engaged: 0.03, total_interactions: 0.045, likes: 0.03, comments: 0.003, shares: 0.005, saves: 0.007, profile_links_taps: 0.001, replies: 0.001, reposts: 0.002 };
    const names = metric.split(",");
    // One name Meta refuses for one account: it refuses the whole read, so the others must be asked without it.
    const unknown = names.find((n) => !(n in SHARE) || (n === "profile_links_taps" && ig.id === "3003"));
    if (unknown !== undefined) return metaError(`(#100) metric[${names.indexOf(unknown)}] must be one of the following values: ${Object.keys(SHARE).join(", ")}`);
    const viewsOn = (s) => Math.round(ig.followers_count * (0.25 + hash(`${ig.id}-${s}`) * 0.5));
    // Day by day: reach only, each value closed by the end of its day.
    if (q.get("metric_type") === "time_series") {
      if (metric !== "reach") return metaError("(#100) metric_type time_series is only available for reach");
      return { data: [{ name: "reach", period: "day", title: "Accounts reached", values: starts.filter((s) => closes(s) <= now).map((s) => ({ value: Math.round(viewsOn(s) * SHARE.reach), end_time: stamp(closes(s)) })), id: `${ig.id}/insights/reach/day` }] };
    }
    // A total over the span.
    if (q.get("metric_type") !== "total_value") return metaError("(#100) metric_type must be total_value");
    // Who, or on what: 30 days at most, one breakdown at a time.
    const split = q.get("breakdown");
    if (split) {
      if (until - since > 30 * DAY) return metaError("(#100) There cannot be more than 30 days (2592000 s) between since and until");
      const parts = { follow_type: { reach: [["FOLLOWER", 0.31], ["NON_FOLLOWER", 0.66], ["UNKNOWN", 0.03]] }, media_product_type: { views: [["REEL", 0.58], ["CAROUSEL_CONTAINER", 0.17], ["POST", 0.09], ["STORY", 0.13], ["AD", 0.03]] } }[split]?.[metric];
      if (!parts) return metaError(`(#100) (${metric}) does not support the breakdown ${split}`);
      const sum = starts.reduce((n, s) => n + Math.round(viewsOn(s) * SHARE[metric]), 0);
      return { data: [{ name: metric, period: "day", title: metric, total_value: { value: sum, breakdowns: [{ dimension_keys: [split], results: parts.map(([name, part]) => ({ dimension_values: [name], value: Math.round(sum * part) })) }] }, id: `${ig.id}/insights/${metric}/day` }] };
    }
    // The newest two days haven't arrived yet: an empty answer, not zeros.
    const arrived = starts.filter((s) => now - s >= 2 * DAY);
    if (!arrived.length) return { data: [] };
    return { data: names.map((name) => ({ name, period: "day", title: name, total_value: { value: arrived.reduce((sum, s) => sum + Math.round(viewsOn(s) * SHARE[name]), 0) }, id: `${ig.id}/insights/${name}/day` })) };
  }
  if (page && b === "leadgen_forms") {
    if (!leadsAllowed()) return metaError("(#200) Requires pages_manage_ads permission to manage the object", 200);
    const forms = FORMS.filter((f) => f.page === page.id);
    const fields = q.get("fields") ?? "";
    return { data: forms.map((f) => ({ id: f.id, name: f.name, status: f.status, leads_count: leadsStore.filter((l) => l.form === f.id).length, locale: f.locale, ...(fields.includes("questions") ? { questions: f.questions } : {}) })), paging: { cursors: { before: "a", after: "b" } } };
  }
  const form = FORMS.find((f) => f.id === a);
  if (form && b === "leads") {
    if (!leadsAllowed()) return metaError("(#200) Requires leads_retrieval permission", 200);
    // Like some forms: the time filter is refused, the app filters itself.
    if (form.id === "7002" && q.get("filtering")) return metaError("(#100) Filtering field time_created is not supported");
    let all = leadsStore.filter((l) => l.form === form.id).sort((x, y) => y.created - x.created);
    const filter = q.get("filtering") ? JSON.parse(q.get("filtering")) : [];
    for (const f of filter) if (f.field === "time_created" && f.operator === "GREATER_THAN") all = all.filter((l) => l.created / 1000 > Number(f.value));
    const after = Number(q.get("after") || 0);
    const limit = Number(q.get("limit") || 25);
    const slice = all.slice(after, after + limit);
    return { data: slice.map(leadBody), paging: { cursors: { before: String(after), after: String(after + limit) }, ...(after + limit < all.length ? { next: "https://graph.facebook.com/next" } : {}) } };
  }
  if (page && !b) return { id: page.id, name: page.name, link: `https://www.facebook.com/${page.id}`, followers_count: page.followers, fan_count: page.followers, picture: { data: { url: pic(`face${page.id}`) } } };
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
    // The account's latest reels, put on the Page too, a few minutes later.
    const twins = page.ig ? media(page.ig.id).slice(0, 40).filter((m) => m.media_product_type === "REELS").map((m) => ({ id: `${page.id}_8${m.id}`, message: m.caption, created_time: new Date(Date.parse(m.timestamp) + 90_000).toISOString().replace(".000Z", "+0000"), permalink_url: `https://www.facebook.com/reel/${m.id}`, full_picture: pic(m.id), status_type: "added_video", shares: { count: 2 }, attachments: { data: [{ media_type: "video", type: "video_inline" }] }, reactions: { data: [], summary: { total_count: 12 } } })) : [];
    return { data: [...twins, ...Array.from({ length: 24 }, (_, i) => { const r = hash(`${page.id}-p-${i}`); return { id: `${page.id}_7${i}`, message: `Publication ${i + 1}`, created_time: new Date(Date.now() - i * 3.3 * DAY).toISOString().replace(".000Z", "+0000"), permalink_url: `https://www.facebook.com/${page.id}/posts/${i}`, full_picture: pic(`${page.id}_7${i}`), status_type: r < 0.4 ? "added_video" : "added_photos", shares: { count: Math.round(r * 9) }, attachments: { data: [{ media_type: r < 0.4 ? "video" : "photo", type: r < 0.4 ? "video_inline" : "photo" }] }, reactions: { data: [], summary: { total_count: Math.round(20 + r * 80) } } }; })] };
  }
  // A media's or a post's numbers.
  if (b === "insights") {
    const metric = q.get("metric");
    if (a.includes("_") && metric === "post_video_retention_graph") return { data: [{ name: metric, period: "lifetime", values: [{ value: Object.fromEntries(Array.from({ length: 41 }, (_, i) => [String(i), i ? Math.round((0.14 + 0.86 * Math.exp(-i / (2 + hash(a) * 3))) * (1 - i / 110) * 1000) / 1000 : 1])) }] }] };
    if (a.includes("_") && metric === "post_video_avg_time_watched") return { data: [{ name: metric, period: "lifetime", values: [{ value: Math.round(4000 + hash(a) * 9000) }] }] };
    if (a.includes("_") && q.get("breakdown") === "is_from_followers") { const n = Math.round(300 + hash(a + "post_media_view") * 2000); return { data: [{ name: metric, period: "lifetime", values: [{ value: Math.round(n * 0.24), is_from_followers: "1" }, { value: n - Math.round(n * 0.24), is_from_followers: "0" }] }] }; }
    if (a.includes("_")) return { data: metric.split(",").map((name) => ({ name, period: "lifetime", values: [{ value: Math.round(300 + hash(a + name) * 2000) }] })) };
    const owner = PAGES.map((p) => p.ig).find((g) => g && a.startsWith(g.id));
    if (!owner) return metaError("(#100) Unsupported get request");
    if (refusedKey) return refusedKey;
    const m = media(owner.id).find((x) => x.id === a);
    // The oldest posts date from before the account became a professional one: no numbers, ever.
    if (Number(a.slice(-3)) >= 60) return metaError("(#100) Incorrect request: media posted before business account conversion", 100, 2108006);
    const names = metric.split(",");
    // Reels: the people who followed or opened the profile from one aren't given.
    if (m.media_product_type === "REELS" && names.some((n) => n === "follows" || n === "profile_visits")) return metaError("(#100) The Media Insights API does not support the follows metric for this media product type.");
    if (noExtra && names.some((n) => n === "reposts" || n === "reels_skip_rate")) return metaError(`(#100) metric[0] must be one of the following values: reach, views, likes`);
    if (names.includes("reels_skip_rate") && m.media_product_type !== "REELS") return metaError("(#100) The Media Insights API does not support the reels_skip_rate metric for this media product type.");
    if (m.media_type === "CAROUSEL_ALBUM" && names.includes("follows")) return metaError("(#100) The Media Insights API does not support the follows metric for this media product type.");
    const r = hash(a);
    const reel = m.media_product_type === "REELS";
    const evening = new Date(m.timestamp.replace("+0000", "Z")).getUTCHours() === 23;
    const views = Math.round(owner.followers_count * (reel ? 1.6 : 0.4) * (0.5 + r) * (evening ? 1.7 : 1));
    const values = { reach: Math.round(views * 0.8), views, likes: m.like_count, comments: m.comments_count, shares: Math.round(views * 0.006), saved: Math.round(views * (reel ? 0.004 : 0.02)), total_interactions: m.like_count + m.comments_count + Math.round(views * 0.02), follows: Math.round(views * 0.002), profile_visits: Math.round(views * 0.01), reposts: Math.round(views * 0.0015), reels_skip_rate: Math.round((22 + r * 30) * 10) / 10, ig_reels_avg_watch_time: Math.round(3200 + r * 2500), ig_reels_video_view_total_time: Math.round(views * 4000), facebook_views: Math.round(views * 0.17), total_viewers: Math.round(views * 0.8 * 1.13), total_likes: m.like_count + 6, total_comments: m.comments_count + 1 };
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

// ---------------------------------------------------------------- Google Calendar

const calendars = new Map();
let calendarSeq = 0;
// The person's own events: around today, in Montreal time.
function ownEvents() {
  const at = (days, hour) => { const d = new Date(); d.setUTCHours(hour + 5, 0, 0, 0); return new Date(d.getTime() + days * DAY).toISOString(); };
  const date = (days) => new Date(Date.now() + days * DAY).toISOString().slice(0, 10);
  return [
    { id: "own1", status: "confirmed", summary: "Dentiste", location: "Clinique Laval", start: { dateTime: at(1, 15) }, end: { dateTime: at(1, 16) }, htmlLink: "https://www.google.com/calendar/event?eid=own1" },
    { id: "own2", status: "confirmed", summary: "Lunch avec Marc", description: "<b>Resto</b> près du bureau", start: { dateTime: at(2, 12) }, end: { dateTime: at(2, 13) }, htmlLink: "https://www.google.com/calendar/event?eid=own2" },
    { id: "own3", status: "confirmed", summary: "Congé", start: { date: date(4) }, end: { date: date(5) }, htmlLink: "https://www.google.com/calendar/event?eid=own3" },
    { id: "own4", status: "cancelled", summary: "Annulé", start: { dateTime: at(3, 9) }, end: { dateTime: at(3, 10) } },
  ];
}
function calendar(method, path, q, body) {
  if (calendarOff) return { error: { code: 403, message: "Google Calendar API has not been used in project 1 before or it is disabled.", errors: [{ domain: "usageLimits", reason: "accessNotConfigured" }], status: "PERMISSION_DENIED", details: [{ "@type": "type.googleapis.com/google.rpc.ErrorInfo", reason: "SERVICE_DISABLED" }] } };
  const [, , , , calId, events, eventId] = path.split("/").map(decodeURIComponent);
  const gone = { error: { code: 404, message: "Not Found", status: "NOT_FOUND" } };
  if (!calId && method === "POST") {
    const id = `studio${++calendarSeq}@group.calendar.google.com`;
    calendars.set(id, { summary: body.summary, timeZone: body.timeZone, events: new Map() });
    return { kind: "calendar#calendar", id, summary: body.summary };
  }
  if (calId === "primary" && events === "events") {
    const from = Date.parse(q.get("timeMin")), to = Date.parse(q.get("timeMax"));
    return { items: ownEvents().filter((e) => { const s = Date.parse(e.start.dateTime ?? e.start.date); return s >= from - DAY && s < to; }) };
  }
  const cal = calendars.get(calId);
  if (!cal) return gone;
  if (!events) {
    if (method === "DELETE") { calendars.delete(calId); return { __empty: true }; }
    return { id: calId, summary: cal.summary };
  }
  if (!eventId && method === "POST") { const id = `ev${++calendarSeq}`; cal.events.set(id, { ...body, id }); return { id, htmlLink: `https://www.google.com/calendar/event?eid=${id}` }; }
  if (!eventId) return { items: [...cal.events.values()] };
  if (!cal.events.has(eventId)) return method === "DELETE" ? { error: { code: 410, message: "Resource has been deleted", status: "GONE" } } : gone;
  if (method === "DELETE") { cal.events.delete(eventId); return { __empty: true }; }
  if (method === "PATCH") { cal.events.set(eventId, { ...cal.events.get(eventId), ...body }); return cal.events.get(eventId); }
  return cal.events.get(eventId);
}

let drive = {};
function driveFile(id) {
  const f = drive[id];
  if (!f) return null;
  return { id, name: f.name, mimeType: f.folder ? "application/vnd.google-apps.folder" : (f.mime ?? "video/mp4"), ...(f.folder ? {} : { size: String(f.size ?? 1e9) }), webViewLink: `https://drive.google.com/file/d/${id}/view`, trashed: !!f.trashed };
}
function driveApi(path, q) {
  const id = path.match(/^\/drive\/v3\/files\/([\w-]+)$/)?.[1];
  if (id) return driveFile(id) ?? { error: { code: 404, message: `File not found: ${id}.` } };
  const parent = /'([\w-]+)' in parents/.exec(q.get("q") ?? "")?.[1];
  return { files: Object.keys(drive).filter((k) => drive[k].in === parent && !drive[k].trashed).map(driveFile).sort((a, b) => a.name.localeCompare(b.name)) };
}

function google(host, path, q, body, method = "GET") {
  if (host === "www.googleapis.com" && path.startsWith("/drive/v3/")) return driveApi(path, q);
  if (host === "oauth2.googleapis.com" && path === "/revoke") return {};
  if (host === "www.googleapis.com" && path.startsWith("/calendar/v3/")) return calendar(method, path, q, body);
  // Checking a Client ID and secret: a secret that starts with "wrong" is the wrong one; a
  // right pair is told its code is no good.
  if (host === "oauth2.googleapis.com" && body.grant_type === "authorization_code" && body.code !== "g-code") return String(body.client_secret).startsWith("wrong") ? { error: "invalid_client", error_description: "The provided client secret is invalid." } : { error: "invalid_grant", error_description: "Malformed auth code." };
  if (host === "oauth2.googleapis.com") return body.grant_type === "refresh_token" ? (body.refresh_token === "g-refresh" ? { access_token: "g-access-2", expires_in: 3599, token_type: "Bearer" } : { error: "invalid_grant", error_description: "Token has been expired or revoked." }) : { access_token: "g-access", refresh_token: "g-refresh", expires_in: 3599, token_type: "Bearer", scope: lastScope.includes("calendar") ? lastScope.replace(/\bemail\b/, "https://www.googleapis.com/auth/userinfo.email") : "openid https://www.googleapis.com/auth/userinfo.email https://www.googleapis.com/auth/analytics.readonly https://www.googleapis.com/auth/webmasters.readonly https://www.googleapis.com/auth/youtube.readonly https://www.googleapis.com/auth/yt-analytics.readonly" };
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

// ---------------------------------------------------------------- Twilio

let trial = false;
const texts = [];
// Twilio's signature: the address, then every field by name, signed with the Auth Token.
const signed = (url, fields) => createHmac("sha1", "0".repeat(32)).update(Object.keys(fields).sort().reduce((t, k) => t + k + fields[k], url)).digest("base64");
async function playBack(url, fields) {
  const res = await fetch(url, { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded", "x-twilio-signature": signed(url, fields) }, body: new URLSearchParams(fields) });
  return { status: res.status, body: (await res.text()).slice(0, 300) };
}
let noNumber = false;
const line = { keys: {}, apps: {}, numbers: { [`PN${"1".repeat(32)}`]: { phone_number: "+14385550100", voice_url: "" }, [`PN${"2".repeat(32)}`]: { phone_number: "+15145550142", voice_url: "" } } };
const id32 = (prefix, seed) => prefix + Array.from({ length: 32 }, (_, i) => Math.floor(hash(`${seed}-${i}`) * 16).toString(16)).join("");
// [status, body]
function twilio(path, method, auth, body) {
  const m = /^\/2010-04-01\/Accounts\/(AC[0-9a-f]{32})(?:\/(\w+))?(?:\/(\w+))?\.json$/i.exec(path);
  if (!m || auth !== `Basic ${Buffer.from(`${m[1]}:${"0".repeat(32)}`).toString("base64")}`) return [401, { code: 20003, message: "Authenticate", status: 401 }];
  const [, sid, what, one] = m;
  if (!what) return [200, { sid, status: "active", type: trial ? "Trial" : "Full", friendly_name: "Test" }];
  if (what === "Keys" && method === "POST") { const key = id32("SK", `k${Object.keys(line.keys).length}`); line.keys[key] = { friendly_name: body.FriendlyName }; return [201, { sid: key, friendly_name: body.FriendlyName, secret: "standin-secret" }]; }
  if (what === "Applications" && method === "POST") {
    if (one && !line.apps[one]) return [404, { code: 20404, message: "not found", status: 404 }];
    const app = one ?? id32("AP", `a${Object.keys(line.apps).length}`);
    line.apps[app] = { ...line.apps[app], ...body };
    return [one ? 200 : 201, { sid: app, voice_url: body.VoiceUrl }];
  }
  if (method === "DELETE" && (what === "Keys" || what === "Applications")) { delete (what === "Keys" ? line.keys : line.apps)[one]; return [204, null]; }
  if (what === "IncomingPhoneNumbers" && method === "POST" && line.numbers[one]) {
    if ("VoiceUrl" in body) line.numbers[one].voice_url = body.VoiceUrl;
    if ("SmsUrl" in body) line.numbers[one].sms_url = body.SmsUrl;
    return [200, { sid: one, ...line.numbers[one] }];
  }
  if (what === "Messages" && method === "POST") {
    if (!Object.values(line.numbers).some((n) => n.phone_number === body.From)) return [400, { code: 21606, message: "The From phone number is not a valid, SMS-capable inbound phone number", status: 400 }];
    if (trial) return [400, { code: 21608, message: "The number is unverified", status: 400 }];
    if (body.To === "+15145550000") return [400, { code: 21614, message: "'To' number is not a valid mobile number", status: 400 }];
    if (/9999$/.test(body.To ?? "")) return [400, { code: 21610, message: "Attempt to send to unsubscribed recipient", status: 400 }];
    const msg = { sid: id32("SM", `m${texts.length}-${Date.now()}`), to: body.To, from: body.From, body: body.Body, status: "queued", callback: body.StatusCallback };
    texts.push(msg);
    return [201, { sid: msg.sid, status: "queued", to: msg.to, from: msg.from, body: msg.body }];
  }
  if (what === "IncomingPhoneNumbers" && !one) return [200, { incoming_phone_numbers: noNumber ? [] : Object.entries(line.numbers).map(([n, v]) => ({ sid: n, ...v, capabilities: { voice: true } })) }];
  return [404, { code: 20404, message: "not found", status: 404 }];
}

// The Claude API: an answer sent as it is written, as the agents read theirs.
let askedClaude = null;
let saying = null;
let sheet = null;
function stream(res, model, text) {
  res.writeHead(200, { "content-type": "text/event-stream" });
  const send = (type, data) => res.write(`event: ${type}\ndata: ${JSON.stringify({ type, ...data })}\n\n`);
  send("message_start", { message: { id: "msg_standin", type: "message", role: "assistant", model, content: [], stop_reason: null, stop_sequence: null, usage: { input_tokens: 5200, output_tokens: 1 } } });
  send("content_block_start", { index: 0, content_block: { type: "text", text: "" } });
  for (let i = 0; i < text.length; i += 80) send("content_block_delta", { index: 0, delta: { type: "text_delta", text: text.slice(i, i + 80) } });
  send("content_block_stop", { index: 0 });
  send("message_delta", { delta: { stop_reason: "end_turn", stop_sequence: null }, usage: { output_tokens: 900 } });
  send("message_stop", {});
  res.end();
}
const croissant = (seen) => ({
  concept: "Un croissant doré qui dessine une lune.",
  name: "Fournil Belle Lune", tagline: "", initials: "BL", layout: "stacked", font: "playfair", uppercase: false, tracking: 0,
  primary: "#3A2418", accent: "#C67A2B",
  mark: seen
    ? [
        { d: "M58 8 C31 9 11 29 11 53 C11 77 31 93 55 93 C62 93 68 91.5 73 89 L62 72 C45 73 33 63 33 49 C33 38 41 29 53 26 Z", kind: "fill", thickness: 0, holes: false, tone: "main" },
        { d: "M20 33 L38 42 M12.5 58 L33 54 M27 81 L41 66", kind: "line", thickness: 5, holes: false, tone: "second" },
        { d: "M72 32 L76.4 45.6 L90 50 L76.4 54.4 L72 68 L67.6 54.4 L54 50 L67.6 45.6 Z", kind: "fill", thickness: 0, holes: false, tone: "second" },
      ]
    : [{ d: "M70 10 C30 10 10 40 20 65 C30 92 60 95 80 80 C55 80 42 65 44 45 C45 30 55 18 70 10 Z", kind: "fill", thickness: 0, holes: false, tone: "main" }],
});

// Zoho CRM.
const zoho = { accounts: [], contacts: [], deals: [], notes: [], revoked: 0 };
let zohoMandatory = false;
let zohoStale = false;
const zohoOk = (id) => ({ data: [{ code: "SUCCESS", status: "success", message: "record added", details: { id } }] });
function zohoCall(host, path, method, q, auth, body) {
  if (host.startsWith("accounts.zoho.")) {
    if (path === "/oauth/v2/token/revoke") { zoho.revoked++; return [200, { status: "success" }]; }
    if (path !== "/oauth/v2/token") return [404, {}];
    // Zoho answers token errors with 200.
    if (!/^1000\./.test(body.client_id ?? "") || String(body.client_secret).startsWith("wrong")) return [200, { error: "invalid_client" }];
    if (body.grant_type === "authorization_code") return [200, body.code === "z-code" ? { access_token: "z-access", refresh_token: "z-refresh", expires_in: 3600, api_domain: `https://www.zohoapis.${host.slice(14)}`, token_type: "Bearer" } : { error: "invalid_code" }];
    if (body.grant_type === "refresh_token") return [200, body.refresh_token === "z-refresh" ? { access_token: "z-access-2", expires_in: 3600, token_type: "Bearer" } : { error: "invalid_code" }];
    return [200, { error: "unsupported_grant_type" }];
  }
  if (!["Zoho-oauthtoken z-access", "Zoho-oauthtoken z-access-2"].includes(auth) || (zohoStale && auth === "Zoho-oauthtoken z-access")) {
    zohoStale = false;
    return [401, { code: "INVALID_TOKEN", details: {}, message: "invalid oauth token", status: "error" }];
  }
  const next = (list, base) => String(base + list.length + 1);
  if (path === "/crm/v7/org") return [200, { org: [{ company_name: "Techform Inc.", domain_name: "org871234567" }] }];
  if (path === "/crm/v7/settings/fields" && q.get("module") === "Deals") return [200, { fields: [{ api_name: "Deal_Name" }, { api_name: "Stage", pick_list_values: ["Qualification", "Needs Analysis", "Proposal/Price Quote", "Closed Won", "Closed Lost"].map((v) => ({ display_value: v, actual_value: v })) }] }];
  const [record] = body.data ?? [];
  if (path === "/crm/v7/Accounts/upsert") {
    const found = zoho.accounts.find((a) => a.Account_Name === record.Account_Name);
    if (found) return [200, zohoOk(found.id)];
    const id = next(zoho.accounts, 5000000000000);
    zoho.accounts.push({ id, ...record });
    return [201, zohoOk(id)];
  }
  if (path === "/crm/v7/Contacts/upsert" || (path === "/crm/v7/Contacts" && method === "POST")) {
    if (!record.Last_Name) return [400, { data: [{ code: "MANDATORY_NOT_FOUND", status: "error", message: "required field not found", details: { api_name: "Last_Name" } }] }];
    const found = path.endsWith("upsert") && record.Email ? zoho.contacts.find((c) => c.Email === record.Email) : null;
    if (found) { Object.assign(found, record); return [200, zohoOk(found.id)]; }
    const id = next(zoho.contacts, 6000000000000);
    zoho.contacts.push({ id, ...record });
    return [201, zohoOk(id)];
  }
  if (path === "/crm/v7/Contacts" && method === "PUT") {
    const found = zoho.contacts.find((c) => c.id === record.id);
    if (!found) return [400, { data: [{ code: "INVALID_DATA", status: "error", message: "the id given seems to be invalid", details: { api_name: "id" } }] }];
    Object.assign(found, record);
    return [200, zohoOk(found.id)];
  }
  if (path === "/crm/v7/Deals" && method === "POST") {
    if (zohoMandatory) return [400, { data: [{ code: "MANDATORY_NOT_FOUND", status: "error", message: "required field not found", details: { api_name: "Lead_Source" } }] }];
    const id = next(zoho.deals, 7000000000000);
    zoho.deals.push({ id, ...record });
    return [201, zohoOk(id)];
  }
  if (path === "/crm/v7/Deals" && method === "PUT") {
    const found = zoho.deals.find((d) => d.id === record.id);
    if (!found) return [400, { data: [{ code: "INVALID_DATA", status: "error", details: { api_name: "id" } }] }];
    Object.assign(found, record);
    return [200, zohoOk(found.id)];
  }
  const note = /^\/crm\/v7\/Deals\/(\d+)\/Notes$/.exec(path);
  if (note && method === "POST") { const id = next(zoho.notes, 8000000000000); zoho.notes.push({ id, deal: note[1], ...record }); return [201, zohoOk(id)]; }
  return [404, { code: "INVALID_URL_PATTERN", status: "error" }];
}

// Microsoft 365.
const boxes = new Map();
const boxOf = (who) => { const k = who.toLowerCase(); if (!boxes.has(k)) boxes.set(k, []); return boxes.get(k); };
let msExpire = false;
let msConsent = false;
let msN = 0;
const BAD_TENANT = "00000000-0000-0000-0000-000000000bad";
const graphMessage = (m) => ({ id: m.id, internetMessageId: m.internetMessageId, subject: m.subject, body: { contentType: "text", content: m.body }, from: m.from ? { emailAddress: { address: m.from } } : null, toRecipients: m.to.map((a) => ({ emailAddress: { address: a } })), ccRecipients: [], receivedDateTime: m.at, sentDateTime: m.at, hasAttachments: false, webLink: `https://outlook.office365.com/owa/?ItemID=${m.id}`, isDraft: m.draft });
function deliverMail(m) {
  for (const who of [m.from, ...m.to]) if (who) boxOf(who).push({ ...m, id: `AAMk${++msN}`, draft: false });
}
function microsoft(host, path, method, q, auth, body) {
  if (host === "login.microsoftonline.com") {
    const [, tenant] = path.split("/");
    if (tenant === BAD_TENANT) return [400, { error: "invalid_request", error_description: "AADSTS90002: Tenant '…0bad' not found." }];
    if (String(body.client_secret).startsWith("wrong")) return [401, { error: "invalid_client", error_description: "AADSTS7000215: Invalid client secret provided." }];
    if (body.grant_type === "client_credentials") return [200, { access_token: "ms-app", expires_in: 3599, token_type: "Bearer" }];
    if (body.grant_type === "authorization_code") {
      const who = body.code?.startsWith("ms-code:") ? Buffer.from(body.code.slice(8), "base64url").toString() : null;
      return who ? [200, { access_token: `ms-access:${who}:0`, refresh_token: `ms-refresh:${who}:0`, expires_in: 3599, token_type: "Bearer" }] : [400, { error: "invalid_grant", error_description: "AADSTS70000: bad code" }];
    }
    if (body.grant_type === "refresh_token") {
      if (msExpire) return [400, { error: "invalid_grant", error_description: "AADSTS50173: The provided grant has expired due to it being revoked." }];
      const [, who, n] = String(body.refresh_token).split(":");
      return [200, { access_token: `ms-access:${who}:${Number(n) + 1}`, refresh_token: `ms-refresh:${who}:${Number(n) + 1}`, expires_in: 3599, token_type: "Bearer" }];
    }
    return [400, { error: "unsupported_grant_type" }];
  }
  const who = /^Bearer ms-access:([^:]+):/.exec(auth ?? "")?.[1];
  if (!who || msExpire) return [401, { error: { code: "InvalidAuthenticationToken", message: "Access token has expired or is not yet valid." } }];
  if (path === "/v1.0/me") return [200, { mail: who, userPrincipalName: who }];
  const box = boxOf(who);
  if (path === "/v1.0/me/messages" && method === "GET") {
    let list = box.filter((m) => !m.draft);
    const search = /participants:([^"]+)/.exec(q.get("$search") ?? "")?.[1]?.toLowerCase();
    if (search) list = list.filter((m) => [m.from, ...m.to].includes(search));
    const since = /receivedDateTime ge (\S+)/.exec(q.get("$filter") ?? "")?.[1];
    if (since) list = list.filter((m) => m.at >= since);
    list = [...list].sort((a, b) => a.at.localeCompare(b.at));
    return [200, { value: list.slice(0, Number(q.get("$top") ?? 10)).map(graphMessage) }];
  }
  if (path === "/v1.0/me/messages" && method === "POST") {
    const m = { id: `AAMk${++msN}`, internetMessageId: `<draft${msN}@stand-in>`, subject: body.subject, body: body.body?.content ?? "", from: who, to: (body.toRecipients ?? []).map((r) => r.emailAddress.address.toLowerCase()), at: new Date().toISOString(), draft: true };
    box.push(m);
    return [201, graphMessage(m)];
  }
  const send = /^\/v1\.0\/me\/messages\/([^/]+)\/send$/.exec(path);
  if (send && method === "POST") {
    const m = box.find((x) => x.id === decodeURIComponent(send[1]));
    if (!m) return [404, { error: { code: "ErrorItemNotFound" } }];
    m.draft = false;
    m.at = new Date().toISOString();
    for (const to of m.to) boxOf(to).push({ ...m, id: `AAMk${++msN}` });
    return [202, null];
  }
  return [404, { error: { code: "ResourceNotFound" } }];
}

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
  if (host === "__noleads") { noLeads = q.get("on") === "1"; return json(res, { noLeads }); }
  if (host === "__lead") {
    const n = leadsStore.length;
    const email = q.get("email") || `nouveau${n}@exemple.ca`;
    const l = { id: String(900000000000000 + Date.now()), form: "7001", created: Date.now(), name: q.get("name") || `Nouveau Lead${n}`, email, phone: q.get("phone") || `+1438555${String(2000 + n).slice(-4)}`, ad: ADS[n % 3], platform: "ig" };
    leadsStore.push(l);
    return json(res, leadBody(l));
  }
  if (host === "__expire") { expire = q.get("on") === "1"; return json(res, { expire }); }
  if (host === "__small") { small = q.get("on") === "1"; return json(res, { small }); }
  if (host === "__pic") {
    if (path.startsWith("/ended-")) { res.writeHead(403); return res.end("URL signature expired"); }
    const png = picture(path, ...(path.startsWith("/face") ? [320, 320] : []));
    res.writeHead(200, { "content-type": "image/png", "content-length": String(png.length) });
    return res.end(png);
  }
  if (host === "__noextra") { noExtra = q.get("on") === "1"; return json(res, { noExtra }); }
  if (host === "__useronly") { userOnly = q.get("on") === "1"; return json(res, { userOnly }); }
  if (host === "__trial") { trial = q.get("on") === "1"; return json(res, { trial }); }
  if (host === "__nonumber") { noNumber = q.get("on") === "1"; return json(res, { noNumber }); }
  if (host === "__twilio") return json(res, line);
  if (host.startsWith("__trial") && host !== "__trial") return json(res, trialsControl(host, q));
  if (host.startsWith("__stripe")) return json(res, await stripeControl(host, q));
  if (host === "api.stripe.com") return stripeCall(req, res, path, q, raw, PORT, json);
  if (host === "checkout.stripe.com") return stripePage(req, res, path, q);
  if (host === "__texts") return json(res, texts);
  if (host === "__reply") {
    const number = Object.values(line.numbers).find((n) => n.sms_url);
    if (!number) return json(res, { error: "no number sends its texts to the app yet" }, 409);
    const fields = { AccountSid: `AC${"0".repeat(32)}`, From: q.get("from") || "+14385552000", To: number.phone_number, Body: q.get("body") ?? "Oui, demain 10 h", MessageSid: q.get("sid") || id32("SM", `in${Date.now()}-${Math.random()}`), NumMedia: q.get("media") || "0", SmsStatus: "received" };
    return json(res, { sent: fields, app: await playBack(number.sms_url, fields) });
  }
  if (host === "__went") {
    const msg = texts.find((m) => m.sid === q.get("sid")) ?? texts.at(-1);
    if (!msg?.callback) return json(res, { error: "no text with a callback" }, 404);
    msg.status = q.get("status") || "delivered";
    const fields = { AccountSid: `AC${"0".repeat(32)}`, MessageSid: msg.sid, MessageStatus: msg.status, To: msg.to, From: msg.from, ...(q.get("code") ? { ErrorCode: q.get("code") } : {}) };
    return json(res, { sent: fields, app: await playBack(msg.callback, fields) });
  }
  if (host === "__drive") { if (raw) drive = JSON.parse(raw); return json(res, drive); }
  if (host === "__say") { saying = q.get("text") || null; return json(res, { saying }); }
  if (host === "__claude") return json(res, askedClaude);
  if (host === "__sheet") { res.writeHead(sheet ? 200 : 404, { "content-type": "image/png" }); return res.end(sheet); }
  if (host === "__zoho") return json(res, zoho);
  if (host === "__zohomandatory") { zohoMandatory = q.get("on") === "1"; return json(res, { zohoMandatory }); }
  if (host === "__zohostale") { zohoStale = q.get("on") === "1"; return json(res, { zohoStale }); }
  if (host === "__mail") {
    deliverMail({ internetMessageId: `<in${Date.now()}${Math.random()}@stand-in>`, subject: q.get("subject") ?? "Re: Votre soumission", body: q.get("body") ?? "Merci, ça me convient.", from: (q.get("from") ?? "").toLowerCase(), to: [(q.get("to") ?? "").toLowerCase()], at: q.get("at") ?? new Date().toISOString() });
    return json(res, { ok: true });
  }
  if (host === "__mailbox") return json(res, boxOf(q.get("who") ?? ""));
  if (host === "__msexpire") { msExpire = q.get("on") === "1"; return json(res, { msExpire }); }
  if (host === "__msconsent") { msConsent = q.get("on") === "1"; return json(res, { msConsent }); }
  if (host.startsWith("accounts.zoho.") || host.startsWith("www.zohoapis.")) {
    if (path === "/oauth/v2/auth") {
      const back = new URL(q.get("redirect_uri"));
      back.searchParams.set("state", q.get("state"));
      if (deny) back.searchParams.set("error", "access_denied");
      else { back.searchParams.set("code", "z-code"); back.searchParams.set("location", "ca"); back.searchParams.set("accounts-server", "https://evil.test"); }
      res.writeHead(302, { location: back.toString() });
      return res.end();
    }
    const [code, out] = zohoCall(host, path, req.method, q, req.headers.authorization, (req.headers["content-type"] ?? "").includes("json") ? JSON.parse(raw || "{}") : Object.fromEntries(new URLSearchParams(raw)));
    return json(res, out, code);
  }
  if (host === "login.microsoftonline.com" && path.endsWith("/oauth2/v2.0/authorize")) {
    const back = new URL(q.get("redirect_uri"));
    back.searchParams.set("state", q.get("state"));
    if (deny) { back.searchParams.set("error", "access_denied"); back.searchParams.set("error_description", "AADSTS65004: User declined to consent."); }
    else if (msConsent) { back.searchParams.set("error", "consent_required"); back.searchParams.set("error_description", "AADSTS65001: The user or administrator has not consented to use the application."); }
    else back.searchParams.set("code", `ms-code:${Buffer.from(q.get("login_hint") || "someone@tf.test").toString("base64url")}`);
    res.writeHead(302, { location: back.toString() });
    return res.end();
  }
  if (host === "login.microsoftonline.com" || host === "graph.microsoft.com") {
    const [code, out] = microsoft(host, path, req.method, q, req.headers.authorization, (req.headers["content-type"] ?? "").includes("json") ? JSON.parse(raw || "{}") : Object.fromEntries(new URLSearchParams(raw)));
    if (out === null) { res.writeHead(code); return res.end(); }
    return json(res, out, code);
  }
  if (host === "api.anthropic.com" && path === "/v1/messages") {
    const asked = JSON.parse(raw || "{}");
    const picture = asked.messages?.[0]?.content?.find?.((c) => c.type === "image")?.source?.data;
    if (picture) sheet = Buffer.from(picture, "base64");
    askedClaude = JSON.parse(JSON.stringify(asked, (k, v) => (k === "data" && typeof v === "string" ? `(${v.length} characters)` : v)));
    if (asked.output_config?.format?.schema?.properties?.mark) return stream(res, asked.model, JSON.stringify(croissant(!!picture)));
    const said = JSON.stringify(asked.messages ?? []);
    // The text agent: a text of its own, or the one a test asks for (/__say?text=...).
    if (asked.output_config?.format?.schema?.properties?.text) {
      const who = /first name: ([^.\\]+)/.exec(said)?.[1] ?? "";
      const biz = /The business: ([^\\]+?)\.\\n/.exec(said)?.[1] ?? "";
      const text = saying ?? `Bonjour ${who}, ici ${biz}. Merci pour votre demande de vidéos! Quand peut-on vous appeler, le matin ou l'après-midi?`;
      return json(res, { id: "msg_standin", type: "message", role: "assistant", model: asked.model, content: [{ type: "text", text: JSON.stringify({ text }) }], stop_reason: "end_turn", stop_sequence: null, usage: { input_tokens: 700, output_tokens: 60 } });
    }
    const fr = /fr/.test(said.slice(0, 400)) || said.includes("Bonjour");
    return json(res, { id: "msg_standin", type: "message", role: "assistant", model: asked.model, content: [{ type: "text", text: JSON.stringify(fr ? { points: ["Veut refaire sa toiture au printemps.", "Budget autour de 12 000 $."], next: "Envoyer la soumission vendredi." } : { points: ["Wants a new roof in the spring.", "Budget around $12,000."], next: "Send the quote Friday." }) }], stop_reason: "end_turn", stop_sequence: null, usage: { input_tokens: 420, output_tokens: 60 } });
  }
  // A recording, played with ranges as the phone company does.
  if (host === "api.twilio.com" && /\/Recordings\/RE[0-9a-f]{32}\.mp3$/.test(path)) {
    const sid = /^\/2010-04-01\/Accounts\/(AC[0-9a-f]{32})\//.exec(path)?.[1];
    if (!sid || req.headers.authorization !== `Basic ${Buffer.from(`${sid}:${"0".repeat(32)}`).toString("base64")}`) return json(res, { code: 20003, message: "Authenticate", status: 401 }, 401);
    const audio = readFileSync(process.env.STAND_IN_TONE ?? new URL("./stand-in-tone.mp3", import.meta.url));
    const range = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range ?? "");
    if (range) {
      const from = Number(range[1]);
      const to = Math.min(range[2] ? Number(range[2]) : audio.length - 1, audio.length - 1);
      res.writeHead(206, { "content-type": "audio/mpeg", "content-length": String(to - from + 1), "content-range": `bytes ${from}-${to}/${audio.length}`, "accept-ranges": "bytes" });
      return res.end(audio.subarray(from, to + 1));
    }
    res.writeHead(200, { "content-type": "audio/mpeg", "content-length": String(audio.length), "accept-ranges": "bytes" });
    return res.end(audio);
  }
  if (host === "api.twilio.com") {
    const [code, body] = twilio(path, req.method, req.headers.authorization, Object.fromEntries(new URLSearchParams(raw)));
    if (code === 204) { res.writeHead(204); return res.end(); }
    return json(res, body, code);
  }
  if (host === "__calendaroff") { calendarOff = q.get("on") === "1"; return json(res, { calendarOff }); }
  if (host === "__calendar") return json(res, Object.fromEntries([...calendars].map(([id, c]) => [id, { summary: c.summary, events: [...c.events.values()] }])));
  // Access that has ended: Meta answers 190, Google refuses to refresh.
  if (expire && host === "graph.facebook.com") return json(res, { error: { message: "Error validating access token: The session has been invalidated because the user changed their password.", type: "OAuthException", code: 190, error_subcode: 460 } }, 400);
  if (expire && host === "oauth2.googleapis.com") return json(res, { error: "invalid_grant", error_description: "Token has been expired or revoked." }, 400);

  // The sign-in pages: straight back with a code, or with a refusal.
  if ((host === "www.facebook.com" && path.endsWith("/dialog/oauth")) || (host === "accounts.google.com" && path.endsWith("/auth"))) {
    const back = new URL(q.get("redirect_uri"));
    if (host === "accounts.google.com") lastScope = q.get("scope") ?? "";
    else if (q.get("scope")) metaScope = metaScope.includes("leads_retrieval") ? metaScope : (q.get("scope") ?? "");
    if (host === "www.facebook.com" && (q.get("scope") ?? "").includes("instagram_content_publish")) asksPublish = true;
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
        log.push(`  batch ${u.pathname.replace(/\d{5,}/g, "#")}${u.searchParams.get("metric") ? ` metric=${u.searchParams.get("metric").slice(0, 40)}` : ""}`);
        const body = meta(u.pathname, u.searchParams, u.searchParams.get("access_token") ?? form.get("access_token") ?? "");
        return { code: body.error ? 400 : 200, body: JSON.stringify(body) };
      }));
    }
    const posting = await trialsCall(req.method, `/${inner}`, q, raw, PAGES.flatMap((p) => (p.ig ? [p.ig.id] : [])), q.get("access_token") ?? new URLSearchParams(raw).get("access_token") ?? "");
    if (posting === "cut") return req.socket.destroy();
    if (posting) return json(res, posting[1], posting[0]);
    const body = meta(`/${inner}`, q, q.get("access_token") ?? "");
    return json(res, body, body.error ? 400 : 200);
  }
  let body = {};
  try { body = (req.headers["content-type"] ?? "").includes("json") ? JSON.parse(raw || "{}") : Object.fromEntries(new URLSearchParams(raw)); } catch {}
  const out = google(host, path, q, body, req.method);
  if (out.__empty) { res.writeHead(204); return res.end(); }
  return json(res, out, out.error ? (out.error === "invalid_client" ? 401 : typeof out.error === "string" ? 400 : (out.error.code ?? 400)) : 200);
}).listen(PORT, "127.0.0.1", () => console.log(`stand-in on :${PORT}`));

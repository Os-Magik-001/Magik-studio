import "server-only";
import type { Viewer } from "@/lib/auth";
import { getBrand } from "@/lib/brand-server";
import type { T } from "@/lib/i18n";
import { agencyDb } from "@/lib/supabase/agency";
import { createClient } from "@/lib/supabase/server";
import type { Db } from "@/lib/supabase/admin";
import { advise, type Tip } from "@/lib/analytics/advice";
import { postCards, type PostCard } from "@/lib/analytics/cards";
import { change, coverage, followersTotal, has, indexDays, place, score, series, settledSeries, sumOf, within, type DayIndex } from "@/lib/analytics/compute";
import { loadNumbers, loadPages, loadPillars, zoneOf } from "@/lib/analytics/data";
import type { Headline, HeadlineKey } from "@/lib/analytics/headline";
import { addDays, dayIn, daysEnding, instantAt, shortDay, today, validZone } from "@/lib/analytics/time";
import { KIND, type AccountRow, type PostKind, type Scope } from "@/lib/analytics/types";
import { chunks, everyRow, leadRow, pageOwners, type LeadRow } from "@/lib/crm/client-leads";
import { leadAdvice, type LeadTip, type TipAd, type TipCall, type TipLead } from "@/lib/crm/lead-tips";
import { fullName } from "@/lib/crm/types";
import { goalsFor, type Goal } from "./goals";
import { isMonth, monthOf, openingMonth, shiftMonth, type Month } from "./month";

// The monthly report of a client, or of the studio itself: the leads and where they stand, what
// the Meta campaigns cost and brought, the videos that went out, every page's numbers, and what
// to do next month. Everything comes from numbers already stored; a part without any is null and
// isn't shown. What the ads cost and how the leads are called stay with the studio's managers.

export type LeadsPart = {
  total: number;
  before: number;
  change: number | null;
  states: Record<string, number>;
  perDay: number[];
  // How many were called, and picked up (null for a client: the calls are the studio's).
  called: number | null;
  reached: number | null;
  booked: number;
  won: number;
  firstCall: number | null;
  rows: LeadRow[];
};
export type Campaign = { id: string; name: string; spend: number | null; leads: number; meetings: number; clicks: number; impressions: number; perLead: number | null; perMeeting: number | null; currency: string | null; ads: { id: string; name: string; spend: number | null; leads: number; meetings: number; perLead: number | null; running: boolean | null }[] };
export type AdsPart = { campaigns: Campaign[]; spend: number | null; currency: string | null; leads: number; clicks: number; impressions: number; perLead: number | null; perLeadChange: number | null; perMeeting: number | null };
export type VideosPart = { videos: number; videosBefore: number | null; others: number; views: number; watch: number | null; posts: PostCard[]; pages: number };
export type Report = {
  month: Month;
  zone: string;
  // The months one can go to.
  earlier: string | null;
  later: string | null;
  // The days, to name them under the charts.
  labels: string[];
  leads: LeadsPart | null;
  ads: AdsPart | null;
  videos: VideosPart | null;
  headlines: Headline[];
  pages: { name: string; kind: AccountRow["kind"]; headlines: Headline[] }[];
  goals: Goal[];
  // The page the posts goal is about, when there are several.
  postsOn: string | null;
  leadTips: LeadTip[];
  pageTips: Tip[];
};

const VIDEO: PostKind[] = ["reel", "short", "video", "live"];
const KEYS: HeadlineKey[] = ["views", "reach", "interactions", "followers", "profile_visits", "link_clicks"];
const REACHED = new Set(["talked", "booked", "not_interested", "not_qualified", "call_back"]);
const BOOKED = new Set(["call_booked", "quote", "won"]);

export async function loadReport(viewer: Viewer, scope: Scope, wanted: string | undefined, t: T): Promise<Report | null> {
  const manager = viewer.role === "admin";
  // A client only ever reads their own.
  if (!manager && (viewer.role !== "client" || !scope.clientId || scope.clientId !== viewer.clientId)) return null;
  const [{ accounts }, brand, db] = await Promise.all([loadPages(scope), getBrand(), agencyDb()]);
  const active = brand.hiddenApps.includes("analytics") ? [] : accounts.filter((a) => a.active);
  // Pages often come without a time zone of their own (UTC): the studio's is the right one then.
  const paged = active.length ? zoneOf(active) : "UTC";
  const zone = paged === "UTC" ? await studioZone(db, viewer) : paged;
  const now = today(zone);
  const month = monthOf(isMonth(wanted) ? wanted : openingMonth(now), now) ?? monthOf(shiftMonth(now.slice(0, 7), -1), now)!;

  const social = active.filter((a) => KIND[a.kind].social);
  // The page the week's plan is made for.
  const lead = social.find((a) => a.kind === "instagram") ?? social.find((a) => a.kind === "facebook") ?? social[0];
  const [numbers, pillars, crm, first] = await Promise.all([
    loadNumbers(active, [addDays(month.to, -186), month.before.from].sort()[0]),
    loadPillars(scope),
    brand.hiddenApps.includes("crm") ? null : leadsAndAds(db, scope, month, zone, manager, t),
    firstMonth(db, scope, active, zone),
  ]);
  const index = indexDays(numbers.days);
  const placed = place(numbers.posts, new Map(active.map((a) => [a.id, zone])));
  const days = daysEnding(month.to, month.days);
  const past = placed.filter((p) => p.day <= month.to);

  // ---- the videos
  const inMonth = within(placed, days);
  const videos = inMonth.filter((p) => VIDEO.includes(p.kind));
  const earlierVideos = within(placed, daysEnding(month.before.to, month.before.days)).filter((p) => VIDEO.includes(p.kind));
  const watched = videos.map((p) => p.metrics.avg_watch_seconds).filter((v): v is number => typeof v === "number" && v > 0);
  const best = [...inMonth].sort((a, b) => score(b) - score(a)).slice(0, 60);
  const advice = social.length ? advise({ accounts: active, index, posts: past, lists: numbers.lists, end: month.to, pillars }, t.lang) : null;

  return {
    month,
    zone,
    earlier: first && first < month.key ? shiftMonth(month.key, -1) : null,
    later: monthOf(shiftMonth(month.key, 1), now) ? shiftMonth(month.key, 1) : null,
    labels: days.map((d) => shortDay(d, t.lang)),
    leads: crm?.leads ?? null,
    ads: crm?.ads ?? null,
    videos: inMonth.length
      ? {
          videos: videos.length,
          videosBefore: earlierVideos.length || placed.some((p) => p.day < month.before.from) ? earlierVideos.length : null,
          others: inMonth.length - videos.length,
          views: videos.reduce((s, p) => s + (p.metrics.views ?? 0), 0),
          watch: watched.length ? watched.reduce((s, v) => s + v, 0) / watched.length : null,
          posts: await postCards(best, within(placed, daysEnding(month.to, 90)), new Map(active.map((a) => [a.id, a])), t),
          pages: new Set(inMonth.map((p) => p.account_id)).size,
        }
      : null,
    headlines: monthHeadlines(index, social, month),
    pages: social.length > 1 ? social.map((a) => ({ name: a.handle ?? a.name, kind: a.kind, headlines: monthHeadlines(index, [a], month) })).filter((p) => p.headlines.length) : [],
    goals: goalsFor({
      days: month.days,
      nextDays: lengthAfter(month),
      leads: manager ? (crm?.leads?.total ?? 0) : 0,
      adLeads: manager ? (crm?.ads?.leads ?? 0) : 0,
      spend: manager ? (crm?.ads?.spend ?? null) : null,
      ads: manager ? (crm?.ads?.campaigns ?? []).flatMap((c) => c.ads) : [],
      firstCall: manager ? (crm?.leads?.firstCall ?? null) : null,
      posts: lead ? inMonth.filter((p) => p.account_id === lead.id).length : null,
      perWeek: advice?.plan.perWeek[0]?.count ?? 0,
    }),
    postsOn: social.length > 1 ? t(KIND[lead.kind].name) : null,
    leadTips: crm?.tips ?? [],
    pageTips: advice ? [...advice.tips].sort((a, b) => b.weight - a.weight) : [],
  };
}

const lengthAfter = (m: Month) => {
  const next = `${shiftMonth(m.key, 1)}-01`;
  return Math.round((Date.parse(`${shiftMonth(m.key, 2)}-01T00:00:00Z`) - Date.parse(`${next}T00:00:00Z`)) / 86_400_000);
};

async function studioZone(db: Db, viewer: Viewer) {
  const [{ data: calendar }, { data: page }] = await Promise.all([db.from("seller_calendars").select("timezone").eq("profile_id", viewer.id).maybeSingle(), db.from("analytics_accounts").select("timezone").is("client_id", null).neq("timezone", "UTC").limit(1).maybeSingle()]);
  return validZone(calendar?.timezone ?? page?.timezone ?? "America/Toronto");
}

// The oldest month there is something to say about.
async function firstMonth(db: Db, scope: Scope, accounts: AccountRow[], zone: string): Promise<string | null> {
  const supabase = await createClient();
  const { owner } = await pageOwners(db);
  const pages = [...owner].filter(([, client]) => client === scope.clientId).map(([page]) => page);
  const [{ data: day }, { data: form }] = await Promise.all([
    accounts.length ? supabase.from("analytics_days").select("day").in("account_id", accounts.map((a) => a.id)).order("day").limit(1).maybeSingle() : Promise.resolve({ data: null }),
    pages.length ? db.from("meta_leads").select("created_at").in("page_id", pages).order("created_at").limit(1).maybeSingle() : Promise.resolve({ data: null }),
  ]);
  return [day?.day?.slice(0, 7), form ? dayIn(form.created_at, zone).slice(0, 7) : undefined].filter((m): m is string => !!m).sort()[0] ?? null;
}

// ---------------------------------------------------------------- the pages' numbers

// The month's headline numbers against the month before, on calendar days. While a month runs,
// its last days can still be missing: the earlier one is cut at the same day.
function monthHeadlines(index: DayIndex, accounts: AccountRow[], month: Month): Headline[] {
  const ids = accounts.map((a) => a.id);
  if (!ids.length) return [];
  const days = daysEnding(month.to, month.days);
  const earlier = daysEnding(month.before.to, month.before.days);
  return KEYS.flatMap((key): Headline[] => {
    if (key === "followers") {
      const f = followersTotal(index, accounts, month.to, month.days);
      if (!f.known) return [];
      const net = series(index, ids, "follows", days);
      return [{ key, value: f.now, change: null, gained: f.gained ?? (coverage(net) >= 0.5 ? sumOf(net) : null), form: f.series ? "level" : "net", lines: [{ page: null, values: f.series ?? net }] }];
    }
    const values = settledSeries(index, ids, key, days);
    if (!has(values)) return [];
    const last = values.findLastIndex((v) => v !== null) + 1;
    const before = month.running ? series(index, ids, key, earlier.slice(0, last)) : series(index, ids, key, earlier);
    const total = (list: (number | null)[]) => (key === "reach" ? sumOf(list) / Math.max(1, list.filter((v) => v !== null).length) : sumOf(list));
    const comparable = coverage(before) >= 0.8 && coverage(values.slice(0, last)) >= 0.5;
    return [{ key, value: total(values), change: comparable ? change(total(values), total(before)) : null, gained: null, form: "line", lines: [{ page: null, values }] }];
  });
}

// ---------------------------------------------------------------- the leads and the campaigns

async function leadsAndAds(db: Db, scope: Scope, month: Month, zone: string, manager: boolean, t: T): Promise<{ leads: LeadsPart | null; ads: AdsPart | null; tips: LeadTip[] }> {
  const { owner, active } = await pageOwners(db);
  const isMine = (page: string) => (owner.get(page) ?? null) === scope.clientId;
  // A client whose Pages bring no lead here has none of this.
  if (scope.clientId && ![...owner].some(([, client]) => client === scope.clientId)) return { leads: null, ads: null, tips: [] };
  const from = instantAt(month.from, 0, 0, zone);
  const to = instantAt(addDays(month.to, 1), 0, 0, zone);
  const span = async (a: string, b: string) => {
    const [forms, created] = await Promise.all([
      everyRow((x, y) => db.from("meta_leads").select("lead_id, page_id, ad_id, ad_name, campaign_id, form_name, platform, organic, created_at").gte("created_at", a).lt("created_at", b).order("created_at").order("id").range(x, y)),
      scope.clientId ? [] : everyRow((x, y) => db.from("leads").select("id, created_at").gte("created_at", a).lt("created_at", b).order("created_at").order("id").range(x, y)),
    ]);
    // Once per person, from the first form they sent in the month.
    const first = new Map<string, (typeof forms)[number] | null>();
    const anyForm = new Set(forms.map((f) => f.lead_id));
    for (const f of forms) if (isMine(f.page_id) && !first.has(f.lead_id)) first.set(f.lead_id, f);
    for (const c of created) if (!anyForm.has(c.id)) first.set(c.id, null);
    return first;
  };
  const [first, prior] = await Promise.all([span(from, to), span(instantAt(month.before.from, 0, 0, zone), instantAt(addDays(month.before.to, 1), 0, 0, zone))]);

  const people = [];
  const calls: TipCall[] = [];
  for (const ids of chunks([...first.keys()], 150)) {
    const [{ data: found }, { data: made }] = await Promise.all([
      db.from("leads").select("id, first_name, last_name, status, source, answers, owner_id, follow_up_at, created_at").in("id", ids),
      db.from("lead_calls").select("lead_id, outcome, called_at").in("lead_id", ids).order("called_at").limit(5000),
    ]);
    people.push(...(found ?? []));
    for (const c of made ?? []) calls.push({ leadId: c.lead_id, outcome: c.outcome, calledAt: c.called_at });
  }
  const rows: LeadRow[] = [];
  const tipLeads: TipLead[] = [];
  for (const p of people) {
    const f = first.get(p.id) ?? null;
    const row = leadRow(p, f, scope.clientId ?? "studio", t);
    rows.push(row);
    tipLeads.push({ id: p.id, name: fullName(p), status: p.status, ownerId: p.owner_id, at: row.at, followUpAt: p.follow_up_at, adId: f?.ad_id ?? null, adName: f?.ad_name ?? null, formName: f?.form_name ?? null, platform: row.platform });
  }
  rows.sort((a, b) => b.at.localeCompare(a.at));
  const arrived = new Map(rows.map((r) => [r.id, Date.parse(r.at) - 60_000]));
  // Calls from before the form don't answer it.
  const after = calls.filter((c) => Date.parse(c.calledAt) >= (arrived.get(c.leadId) ?? Infinity));

  // ---- the ads, month against month
  const { mine, prior: priorAds, status } = await adRows(db, scope, month, owner);
  const tipAds: TipAd[] = mine.map((a) => {
    const s = status.get(a.ad_id);
    return { adId: a.ad_id, name: a.name, campaign: a.campaign_name, status: s?.status ?? null, currency: a.currency, spend7: month.running ? Number(s?.spend_7 ?? 0) : 0, spend30: Number(a.spend), leads7: s?.leads_7 ?? 0, leads30: a.leads };
  });
  const advice = leadAdvice({ leads: tipLeads, calls: after, ads: tipAds, now: Date.now(), zone, from: Date.parse(from) }, t.lang);
  const lines = new Map(advice.ads.map((l) => [l.adId, l]));

  const bookedIds = new Set([...after.filter((c) => c.outcome === "booked").map((c) => c.leadId), ...people.filter((p) => BOOKED.has(p.status)).map((p) => p.id)]);
  // Each step holds the ones after it: someone with a meeting was reached, whoever noted it.
  const reachedIds = new Set([...bookedIds, ...after.filter((c) => REACHED.has(c.outcome)).map((c) => c.leadId), ...people.filter((p) => p.status === "contacted").map((p) => p.id)]);
  const calledIds = new Set([...reachedIds, ...after.map((c) => c.leadId)]);
  const states: Record<string, number> = {};
  for (const r of rows) states[r.status] = (states[r.status] ?? 0) + 1;
  const dayAt = new Map(daysEnding(month.to, month.days).map((d, i) => [d, i]));
  const perDay = Array.from({ length: month.days }, () => 0);
  for (const r of rows) {
    const i = dayAt.get(dayIn(r.at, zone));
    if (i !== undefined) perDay[i]++;
  }
  const leads: LeadsPart | null =
    rows.length || prior.size || active.some((s) => s.client_id === scope.clientId)
      ? { total: rows.length, before: prior.size, change: change(rows.length, prior.size), states, perDay, called: manager ? calledIds.size : null, reached: manager ? reachedIds.size : null, booked: bookedIds.size, won: states.won ?? 0, firstCall: manager ? advice.stats.firstCall : null, rows }
      : null;

  // One currency for the totals: the one most of the money was spent in.
  const byCurrency = new Map<string, number>();
  for (const a of mine) if (a.currency) byCurrency.set(a.currency, (byCurrency.get(a.currency) ?? 0) + Number(a.spend));
  const currency = [...byCurrency].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
  const same = mine.filter((a) => a.currency === currency);
  const spend = same.reduce((s, a) => s + Number(a.spend), 0);
  const counted = same.reduce((s, a) => s + a.leads, 0);
  const before = priorAds.filter((a) => a.currency === currency);
  const perLead = counted ? spend / counted : null;
  const beforeLeads = before.reduce((s, a) => s + a.leads, 0);
  const perLeadBefore = beforeLeads ? before.reduce((s, a) => s + Number(a.spend), 0) / beforeLeads : null;
  const meetings = same.reduce((s, a) => s + (lines.get(a.ad_id)?.booked ?? 0), 0);

  const campaigns = new Map<string, Campaign>();
  for (const a of [...mine].sort((x, y) => Number(y.spend) - Number(x.spend))) {
    const id = a.campaign_id ?? a.ad_id;
    const c = campaigns.get(id) ?? { id, name: a.campaign_name ?? a.name ?? id, spend: 0, leads: 0, meetings: 0, clicks: 0, impressions: 0, perLead: null, perMeeting: null, currency: a.currency, ads: [] };
    const booked = lines.get(a.ad_id)?.booked ?? 0;
    const s = status.get(a.ad_id)?.status ?? null;
    c.spend = (c.spend ?? 0) + Number(a.spend);
    c.leads += a.leads;
    c.meetings += booked;
    c.clicks += a.clicks;
    c.impressions += a.impressions;
    c.ads.push({ id: a.ad_id, name: a.name ?? a.ad_id, spend: Number(a.spend), leads: a.leads, meetings: booked, perLead: a.leads ? Number(a.spend) / a.leads : null, running: s ? s === "ACTIVE" : null });
    campaigns.set(id, c);
  }
  const list = [...campaigns.values()].map((c) => ({ ...c, perLead: c.leads ? c.spend! / c.leads : null, perMeeting: c.meetings ? c.spend! / c.meetings : null })).sort((a, b) => b.leads - a.leads || b.spend! - a.spend!);
  const ads: AdsPart | null = list.length
    ? {
        campaigns: manager ? list : list.map((c) => ({ ...c, spend: null, perLead: null, perMeeting: null, ads: c.ads.map((a) => ({ ...a, spend: null, perLead: null })) })),
        spend: manager ? spend : null,
        currency,
        leads: counted,
        clicks: mine.reduce((s, a) => s + a.clicks, 0),
        impressions: mine.reduce((s, a) => s + a.impressions, 0),
        perLead: manager ? perLead : null,
        perLeadChange: manager && perLead !== null ? change(perLead, perLeadBefore) : null,
        perMeeting: manager && meetings ? spend / meetings : null,
      }
    : null;
  return { leads, ads, tips: manager ? advice.tips : [] };
}

// The month's ads, and the month's before, that belong to this client (or to the studio): an ad
// is whose the Page its leads came to is, else its campaign's or its ad account's.
async function adRows(db: Db, scope: Scope, month: Month, owner: Map<string, string | null>) {
  const [{ data: rows }, { data: live }] = await Promise.all([
    db.from("lead_ad_months").select("ad_id, month, account_id, name, campaign_id, campaign_name, currency, spend, leads, impressions, clicks").in("month", [month.from, month.before.from]).limit(1000),
    db.from("lead_ads").select("ad_id, status, spend_7, leads_7").limit(1000),
  ]);
  const all = rows ?? [];
  let mineToo: (row: (typeof all)[number]) => boolean = () => scope.clientId === null;
  if ([...owner.values()].some((c) => c !== null) && all.length) {
    const forms = await everyRow((a, b) => db.from("meta_leads").select("ad_id, page_id").in("ad_id", [...new Set(all.map((r) => r.ad_id))]).order("id").range(a, b), 3);
    const byAd = new Map(forms.map((f) => [f.ad_id!, owner.get(f.page_id) ?? null]));
    const byCampaign = new Map<string, string | null>();
    const byAccount = new Map<string, string | null>();
    for (const r of all) {
      const client = byAd.get(r.ad_id);
      if (client === undefined) continue;
      if (r.campaign_id && !byCampaign.has(r.campaign_id)) byCampaign.set(r.campaign_id, client);
      if (r.account_id && !byAccount.has(r.account_id)) byAccount.set(r.account_id, client);
    }
    const whose = (r: (typeof all)[number]) => [byAd.get(r.ad_id), byCampaign.get(r.campaign_id ?? ""), byAccount.get(r.account_id ?? "")].find((c) => c !== undefined) ?? null;
    mineToo = (r) => whose(r) === scope.clientId;
  }
  const mine = all.filter(mineToo);
  return { mine: mine.filter((r) => r.month === month.from && (Number(r.spend) > 0 || r.leads > 0)), prior: mine.filter((r) => r.month === month.before.from), status: new Map((live ?? []).map((a) => [a.ad_id, a])) };
}

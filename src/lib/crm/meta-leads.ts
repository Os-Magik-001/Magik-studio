import "server-only";
import type { Db } from "@/lib/supabase/admin";
import { createPlatformClient } from "@/lib/supabase/admin";
import { scopedClient } from "@/lib/supabase/agency";
import type { Json } from "@/lib/database.types";
import { categoryOf, readPreferences } from "@/lib/preferences";
import { ProviderError, inBatches, num } from "@/lib/analytics/http";
import { graph, ladder, nextPart, readEach, type MetaKeys, type Paging } from "@/lib/analytics/meta";
import { seal, unseal } from "@/lib/analytics/secrets";
import type { Found } from "@/lib/analytics/types";
import { instantOf, leadsCounted, parseLead, phoneKey, type FormInfo, type ParsedLead, type RawLead } from "./meta-parse";

// Leads from the studio's Meta lead ads, into the CRM. The studio's manager signs in to Facebook
// from CRM > Meta ads (the sign-in is an analytics_connections row of the studio, its key shared
// with the Analytics app) and ticks the Pages whose forms feed the CRM (lead_sources). Their new
// leads are read every two minutes while a manager or a seller has Magik OS open, every 15
// minutes otherwise, and when someone presses Refresh: each one becomes a contact (or joins the
// contact with the same email or phone), its answers and ad kept in meta_leads, and the sellers
// are told. What the ads cost is read alongside: lead_ads (the last 7 and 30 days) for the tips,
// lead_ad_months (each calendar month) for the monthly report.

// Without these, Meta gives no leads (and the sign-in has to be made again).
export const LEADS_NEED = ["leads_retrieval", "pages_manage_ads"];
// Without this one, no costs: the leads still come.
export const COSTS_NEED = "ads_read";

// The message a Page keeps when Meta refuses its leads.
export const LEADS_REFUSED = "Meta didn't give access to this Page's leads. Connect again for leads, accept every permission, and use an account that manages the Page and can advertise on it.";
const LEADS_FAILED = "Couldn't read this Page's leads. It will be tried again.";

// The first reading of a Page goes this far back (Meta keeps a lead for 90 days).
const FIRST_DAYS = 90;
// A reading that started this long ago and never finished is taken to have stopped.
const CLAIM_MS = 5 * 60_000;
// What the ads cost is read again after this long.
const COSTS_MS = 6 * 3_600_000;

type Source = { id: string; connection_id: string; page_id: string; name: string; last_lead_at: string | null; synced_at: string | null };
type Connection = { id: string; secrets: string | null; scopes: string[]; status: string };

// ---------------------------------------------------------------- signing in

export const canReadLeads = (scopes: string[]) => LEADS_NEED.every((s) => scopes.includes(s));

// The sign-in made for leads: saved as the studio's own Meta sign-in (the same person's earlier
// one is replaced, the keys of Pages they didn't pick this time kept), and its Facebook Pages
// listed as possible lead sources. A Page that is the only one is turned on at once. Returns
// whether there is anything left to pick.
export async function saveLeadSignIn(db: Db, signed: { externalId: string; label: string; keys: MetaKeys; scopes: string[]; expiresAt: string | null; found: Found[] }, by: string) {
  const { data: before } = await db.from("analytics_connections").select("id, secrets").eq("provider", "meta").eq("external_id", signed.externalId).is("client_id", null).maybeSingle();
  const old = unseal<MetaKeys>(before?.secrets);
  const keys: MetaKeys = { user: signed.keys.user, pages: { ...(old?.pages ?? {}), ...signed.keys.pages } };
  const row = { label: signed.label.slice(0, 200), secrets: seal(keys), scopes: signed.scopes, expires_at: signed.expiresAt, status: "active", error: null, connected_by: by };
  let connectionId = before?.id ?? null;
  if (connectionId) {
    const { error } = await db.from("analytics_connections").update(row).eq("id", connectionId);
    if (error) throw new Error(error.message);
  } else {
    const { data, error } = await db.from("analytics_connections").insert({ ...row, client_id: null, provider: "meta", external_id: signed.externalId }).select("id").single();
    if (error || !data) throw new Error(error?.message ?? "connection");
    connectionId = data.id;
  }

  const pages = signed.found.filter((f) => f.kind === "facebook");
  const { data: known } = await db.from("lead_sources").select("id, page_id");
  const knownBy = new Map((known ?? []).map((s) => [s.page_id, s.id]));
  const whose = await pageClients(db);
  let toPick = false;
  for (const page of pages) {
    const fields = { connection_id: connectionId, name: page.name.slice(0, 200), picture_url: page.picture ?? null };
    const id = knownBy.get(page.externalId);
    if (id) {
      await db.from("lead_sources").update(fields).eq("id", id);
      continue;
    }
    const only = pages.length === 1;
    if (!only) toPick = true;
    const { error } = await db.from("lead_sources").insert({ ...fields, page_id: page.externalId, client_id: whose.get(page.externalId) ?? null, active: only });
    if (error) throw new Error(error.message);
  }
  return { connectionId, pages: pages.length, toPick };
}

// The client each Facebook Page is followed for in Analytics, when it is one client and not also
// the studio itself: its leads are that client's until a manager says otherwise.
async function pageClients(db: Db) {
  const { data } = await db.from("analytics_accounts").select("external_id, client_id").eq("kind", "facebook").eq("active", true).limit(500);
  const by = new Map<string, Set<string | null>>();
  for (const a of data ?? []) by.set(a.external_id, (by.get(a.external_id) ?? new Set()).add(a.client_id));
  return new Map([...by].flatMap(([page, clients]) => (clients.size === 1 ? [[page, [...clients][0]] as const] : [])));
}

// ---------------------------------------------------------------- reading a Page

type FormsAnswer = { data?: { id?: string; name?: string; status?: string; leads_count?: number; locale?: string; questions?: { key?: string; label?: string }[] }[]; paging?: Paging };
const FORMS_ASK = [
  { fields: "id,name,status,leads_count,locale,questions{key,label}", limit: "100" },
  { fields: "id,name,status,locale", limit: "100" },
  { fields: "id,name", limit: "50" },
];
type Form = FormInfo & { count: number | null };

async function formsOf(token: string, pageId: string): Promise<Form[]> {
  const out: Form[] = [];
  let more: Record<string, string> | null = {};
  let from = 0;
  for (let part = 0; part < 5 && more; part++) {
    const [list, at] = await ladder(FORMS_ASK, (ask) => graph<FormsAnswer>(token, `${pageId}/leadgen_forms`, { ...ask, ...more }), from);
    from = at;
    for (const f of list.data ?? []) {
      if (!f.id) continue;
      const questions: Record<string, string> = {};
      for (const q of f.questions ?? []) if (q.key && q.label) questions[q.key] = q.label;
      out.push({ id: f.id, name: f.name?.slice(0, 200) ?? null, locale: f.locale ?? null, questions, count: typeof f.leads_count === "number" ? f.leads_count : null });
    }
    more = nextPart(list.paging);
  }
  return out;
}

// The lead's fields, the full request first: the ad's names can be refused (Meta asks for ad
// permissions for them), and the time filter too, on some forms. Then the leads are filtered here.
const LEAD_FIELDS = ["id,created_time,field_data,ad_id,ad_name,adset_name,campaign_id,campaign_name,form_id,platform,is_organic", "id,created_time,field_data,ad_id,form_id,platform,is_organic", "id,created_time,field_data"];
const seconds = (raw: string | undefined) => Date.parse(instantOf(raw) ?? "") / 1000;

async function leadsOf(token: string, formId: string, since: number): Promise<RawLead[]> {
  const rungs = [...LEAD_FIELDS.map((fields) => ({ fields, filter: true })), ...LEAD_FIELDS.map((fields) => ({ fields, filter: false }))];
  const out: RawLead[] = [];
  let more: Record<string, string> | null = {};
  let from = 0;
  // Up to 2,000 leads a form at a time: the next reading takes the rest.
  for (let part = 0; part < 20 && more; part++) {
    const [list, at] = await ladder(
      rungs,
      (r) => graph<{ data?: RawLead[]; paging?: Paging }>(token, `${formId}/leads`, { fields: r.fields, limit: "100", ...(r.filter ? { filtering: JSON.stringify([{ field: "time_created", operator: "GREATER_THAN", value: since }]) } : {}), ...more }),
      from,
    );
    from = at;
    const rows = list.data ?? [];
    out.push(...rows.filter((r) => seconds(r.created_time) > since));
    // Newest first: once one is older, so are the rest.
    if (rows.some((r) => seconds(r.created_time) <= since)) break;
    more = nextPart(list.paging);
  }
  return out;
}

// A read refused to the Page's key is asked again with the person's own.
async function withKeys<T>(keys: MetaKeys, pageId: string, ask: (token: string) => Promise<T>): Promise<T> {
  const page = keys.pages[pageId];
  if (!page) return ask(keys.user);
  try {
    return await ask(page);
  } catch (e) {
    if (e instanceof ProviderError && e.status === 403) return ask(keys.user);
    throw e;
  }
}

async function readPage(keys: MetaKeys, source: Source) {
  const since = Math.floor((source.last_lead_at ? Date.parse(source.last_lead_at) : Date.now() - FIRST_DAYS * 86_400_000) / 1000) - 1;
  const forms = await withKeys(keys, source.page_id, (token) => formsOf(token, source.page_id));
  const parsed: ParsedLead[] = [];
  let skipped = 0;
  // A form that never had a lead has none to give.
  const worth = forms.filter((f) => f.count !== 0).slice(0, 60);
  await inBatches(worth, 4, async (form) => {
    const raw = await withKeys(keys, source.page_id, (token) => leadsOf(token, form.id, since));
    for (const r of raw) {
      const lead = parseLead(r, form);
      if (lead) parsed.push(lead);
      else skipped++;
    }
  });
  return { parsed: parsed.sort((a, b) => a.createdAt.localeCompare(b.createdAt)), skipped };
}

// ---------------------------------------------------------------- into the CRM

type Arrived = { leadId: string; name: string; again: boolean; form: string | null; ad: string | null; locale: "en" | "fr" };

const fullName = (p: { firstName: string; lastName: string | null }) => [p.firstName, p.lastName].filter(Boolean).join(" ");

// Each lead not seen before becomes a contact, or joins the contact with the same email or phone.
// That contact comes back to the call list: a lost one opens again as new, one in conversation
// gets a call-back now.
async function store(db: Db, pageId: string, leads: ParsedLead[]): Promise<Arrived[]> {
  if (!leads.length) return [];
  const seen = new Set<string>();
  for (let i = 0; i < leads.length; i += 200) {
    const { data } = await db.from("meta_leads").select("external_id").in("external_id", leads.slice(i, i + 200).map((p) => p.externalId));
    for (const row of data ?? []) seen.add(row.external_id);
  }
  const fresh: ParsedLead[] = [];
  for (const p of leads) {
    if (seen.has(p.externalId)) continue;
    seen.add(p.externalId);
    fresh.push(p);
  }
  if (!fresh.length) return [];

  const { data: contacts } = await db.from("leads").select("id, email, phone, status, follow_up_at").order("created_at", { ascending: false }).limit(5000);
  const byEmail = new Map<string, { id: string; status: string; follow_up_at: string | null }>();
  const byPhone = new Map<string, { id: string; status: string; follow_up_at: string | null }>();
  for (const c of contacts ?? []) {
    if (c.email && !byEmail.has(c.email.toLowerCase())) byEmail.set(c.email.toLowerCase(), c);
    const k = phoneKey(c.phone);
    if (k && !byPhone.has(k)) byPhone.set(k, c);
  }

  const arrived: Arrived[] = [];
  for (const p of fresh) {
    const match = (p.email && byEmail.get(p.email)) || (phoneKey(p.phone) && byPhone.get(phoneKey(p.phone)!)) || null;
    let leadId: string;
    if (match) {
      leadId = match.id;
      const reopen = match.status === "lost" ? { status: "new", follow_up_at: p.createdAt } : match.status === "contacted" && !match.follow_up_at ? { follow_up_at: p.createdAt } : null;
      if (reopen) {
        await db.from("leads").update(reopen).eq("id", match.id);
        Object.assign(match, reopen);
      }
    } else {
      const { data, error } = await db
        .from("leads")
        .insert({ first_name: p.firstName, last_name: p.lastName, business: p.business, email: p.email, phone: p.phone, locale: p.locale, status: "new", source: "meta_ads", created_at: p.createdAt })
        .select("id")
        .single();
      if (error || !data) {
        console.error("[crm] meta lead", error?.message);
        continue;
      }
      leadId = data.id;
      const row = { id: data.id, status: "new", follow_up_at: null };
      if (p.email) byEmail.set(p.email, row);
      if (phoneKey(p.phone)) byPhone.set(phoneKey(p.phone)!, row);
    }
    const { error } = await db.from("meta_leads").insert({
      lead_id: leadId,
      external_id: p.externalId,
      page_id: pageId,
      form_id: p.formId,
      form_name: p.formName,
      ad_id: p.adId,
      ad_name: p.adName,
      adset_name: p.adsetName,
      campaign_id: p.campaignId,
      campaign_name: p.campaignName,
      platform: p.platform,
      organic: p.organic,
      answers: p.answers as unknown as Json,
      created_at: p.createdAt,
    });
    // Read at the same moment by another reading: it is already there.
    if (error && error.code !== "23505") console.error("[crm] meta lead answers", error.message);
    if (!error) arrived.push({ leadId, name: fullName(p), again: !!match, form: p.formName, ad: p.adName, locale: p.locale });
  }
  return arrived;
}

// The studio's managers and sellers hear of new leads at once: the sooner a lead is called, the
// likelier they answer. In each person's own language (the EN / FR switch), else the forms'.
async function tell(db: Db, arrived: Arrived[]) {
  if (!arrived.length) return;
  const { data: people } = await db.from("profiles").select("id, preferences, paused_at").in("role", ["admin", "seller"]);
  const to = (people ?? []).filter((p) => !p.paused_at && !(readPreferences(p.preferences).muted ?? []).includes(categoryOf("crm_meta_lead")));
  if (!to.length) return;
  const formsFr = arrived.filter((a) => a.locale === "fr").length * 2 >= arrived.length;
  const one = arrived.length === 1 ? arrived[0] : null;
  const say = (fr: boolean) => ({
    title: (one
      ? fr
        ? `${one.again ? "Revenu par une pub Meta" : "Nouveau lead Meta"} : ${one.name}`
        : `${one.again ? "Back from a Meta ad" : "New Meta lead"}: ${one.name}`
      : fr
        ? `${arrived.length} nouveaux leads Meta`
        : `${arrived.length} new Meta leads`
    ).slice(0, 200),
    body: (one ? [one.form, one.ad].filter(Boolean).join(" · ") || (fr ? "Appelez-le maintenant." : "Call them now.") : arrived.slice(0, 4).map((a) => a.name).join(", ")).slice(0, 300),
  });
  await db.from("notifications").insert(to.map((p) => ({ user_id: p.id, kind: "crm_meta_lead", ...say((readPreferences(p.preferences).lang ?? (formsFr ? "fr" : "en")) === "fr") })));
}

// Facebook's access ended: no lead comes in until a manager connects again, so the managers hear
// it once (the first reading to find it ended), and the notice opens CRM > Meta ads.
async function tellEnded(db: Db) {
  const { data: people } = await db.from("profiles").select("id, preferences, paused_at").eq("role", "admin");
  const rows = (people ?? [])
    .filter((p) => !p.paused_at && !(readPreferences(p.preferences).muted ?? []).includes(categoryOf("crm_meta_ended")))
    .map((p) => {
      const fr = readPreferences(p.preferences).lang !== "en";
      return {
        user_id: p.id,
        kind: "crm_meta_ended",
        title: fr ? "Leads Meta : reconnectez Facebook" : "Meta leads: connect Facebook again",
        body: fr ? "Les nouveaux leads des pubs n'arrivent plus dans le CRM. CRM › Plus › Pubs Meta › Reconnecter." : "New leads from the ads no longer reach the CRM. CRM › More › Meta ads › Connect again.",
      };
    });
  if (rows.length) await db.from("notifications").insert(rows);
}

// ---------------------------------------------------------------- what the ads cost

type Insight = { date_start?: string; ad_id?: string; ad_name?: string; adset_name?: string; campaign_id?: string; campaign_name?: string; spend?: string; impressions?: string; clicks?: string; account_currency?: string; actions?: { action_type?: string; value?: string }[] };

// `span`: Meta's own last days, or every calendar month since a day (one row per ad and month).
async function insights(token: string, account: string, span: "last_7d" | "last_30d" | { since: string; until: string }) {
  const out: Insight[] = [];
  let more: Record<string, string> | null = {};
  for (let part = 0; part < 5 && more; part++) {
    const list = await graph<{ data?: Insight[]; paging?: Paging }>(token, `${account}/insights`, {
      level: "ad",
      ...(typeof span === "string" ? { date_preset: span } : { time_range: JSON.stringify(span), time_increment: "monthly" }),
      fields: span === "last_7d" ? "ad_id,spend,actions" : "ad_id,ad_name,adset_name,campaign_id,campaign_name,spend,impressions,clicks,account_currency,actions",
      limit: "500",
      ...more,
    });
    out.push(...(list.data ?? []));
    more = nextPart(list.paging);
  }
  return out;
}

// Meta's numbers for the ads of the accounts behind the studio's forms (an account counts when
// one of its ads brought a lead). Leaves what was stored when Meta refuses.
async function readCosts(db: Db, keys: MetaKeys) {
  const { data: mine } = await db.from("meta_leads").select("ad_id").not("ad_id", "is", null).gte("created_at", new Date(Date.now() - FIRST_DAYS * 86_400_000).toISOString()).limit(5000);
  const ours = new Set((mine ?? []).map((m) => m.ad_id!));
  if (!ours.size) return;
  const accounts = await graph<{ data?: { id?: string; account_status?: number }[] }>(keys.user, "me/adaccounts", { fields: "id,account_status", limit: "50" });
  const started = new Date().toISOString();
  const rows: Record<string, { ad_id: string; account_id: string; name: string | null; adset_name: string | null; campaign_id: string | null; campaign_name: string | null; currency: string | null; spend_7: number; spend_30: number; leads_7: number; leads_30: number; impressions_30: number; clicks_30: number; updated_at: string }> = {};
  for (const account of (accounts.data ?? []).filter((a) => a.id).slice(0, 15)) {
    const month = await insights(keys.user, account.id!, "last_30d");
    if (!month.some((m) => m.ad_id && ours.has(m.ad_id))) continue;
    const week = await insights(keys.user, account.id!, "last_7d");
    for (const m of month) {
      if (!m.ad_id) continue;
      rows[m.ad_id] = { ad_id: m.ad_id, account_id: account.id!, name: m.ad_name ?? null, adset_name: m.adset_name ?? null, campaign_id: m.campaign_id ?? null, campaign_name: m.campaign_name ?? null, currency: m.account_currency ?? null, spend_7: 0, spend_30: num(m.spend), leads_7: 0, leads_30: leadsCounted(m.actions), impressions_30: Math.round(num(m.impressions)), clicks_30: Math.round(num(m.clicks)), updated_at: started };
    }
    for (const w of week) {
      const row = w.ad_id ? rows[w.ad_id] : null;
      if (row) Object.assign(row, { spend_7: num(w.spend), leads_7: leadsCounted(w.actions) });
    }
  }
  const all = Object.values(rows);
  // Whether each ad still runs: each ad asked on its own (Meta retired the ?ids= list in v26).
  try {
    const status = await readEach<{ effective_status?: string }>(keys.user, all.map((r) => r.ad_id), "effective_status");
    all.forEach((r, i) => Object.assign(r, { status: status[i]?.effective_status ?? null }));
  } catch (e) {
    if (!(e instanceof ProviderError) || e.expired) throw e;
  }
  for (let i = 0; i < all.length; i += 200) {
    const { error } = await db.from("lead_ads").upsert(all.slice(i, i + 200), { onConflict: "agency_id,ad_id" });
    if (error) throw new Error(`ads: ${error.message}`);
  }
  // Ads that no longer spend leave the list.
  await db.from("lead_ads").delete().lt("updated_at", started);
  await readMonths(db, keys, [...new Set(all.map((r) => r.account_id))]);
}

// What the same accounts' ads cost and brought in each calendar month, the last three again each
// time: Meta still adds leads to a month for a few days after it ends.
async function readMonths(db: Db, keys: MetaKeys, accounts: string[]) {
  const now = new Date();
  const since = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 2, 1)).toISOString().slice(0, 10);
  // A day ahead of Meta's clock would be refused: the account's own today is never past this one.
  const until = new Date(now.getTime() - 12 * 3_600_000).toISOString().slice(0, 10);
  const rows = [];
  for (const account of accounts)
    for (const m of await insights(keys.user, account, { since, until })) {
      if (!m.ad_id || !m.date_start) continue;
      rows.push({ ad_id: m.ad_id, month: `${m.date_start.slice(0, 7)}-01`, account_id: account, name: m.ad_name ?? null, campaign_id: m.campaign_id ?? null, campaign_name: m.campaign_name ?? null, currency: m.account_currency ?? null, spend: num(m.spend), leads: leadsCounted(m.actions), impressions: Math.round(num(m.impressions)), clicks: Math.round(num(m.clicks)), updated_at: now.toISOString() });
    }
  for (let i = 0; i < rows.length; i += 200) {
    const { error } = await db.from("lead_ad_months").upsert(rows.slice(i, i + 200), { onConflict: "agency_id,ad_id,month" });
    if (error) throw new Error(`ad months: ${error.message}`);
  }
}

// ---------------------------------------------------------------- a reading

const costsTried = new Map<string, number>();

// Only one reading of a Page at a time.
async function claim(db: Db, id: string) {
  const cutoff = new Date(Date.now() - CLAIM_MS).toISOString();
  const { data } = await db.from("lead_sources").update({ sync_started_at: new Date().toISOString() }).eq("id", id).or(`sync_started_at.is.null,sync_started_at.lt.${cutoff}`).select("id");
  return !!data?.length;
}

export type LeadsReading = { added: number; again: number; skipped: number; failed: string | null };

const REFUSED_MS = 10 * 60_000;
const refusedAt = new Map<string, number>();

// Reads the new leads of one studio's Pages. `olderThan`: only Pages last read at least that long
// ago. `costs`: read what the ads cost too, even if it was read lately.
export async function syncLeads(agencyId: string, options: { olderThan?: number; costs?: boolean } = {}): Promise<LeadsReading> {
  const db = scopedClient(agencyId);
  const out: LeadsReading = { added: 0, again: 0, skipped: 0, failed: null };
  const { data: sources } = await db.from("lead_sources").select("id, connection_id, page_id, name, last_lead_at, synced_at").eq("active", true);
  if (!sources?.length) return out;
  const cutoff = Date.now() - (options.olderThan ?? 0);
  // A Page Meta has just refused is left alone a while, unless someone asks for it.
  const due = sources.filter((s) => (!s.synced_at || Date.parse(s.synced_at) <= cutoff) && !(options.olderThan && Date.now() - (refusedAt.get(s.id) ?? 0) < REFUSED_MS));
  const { data: connections } = await db.from("analytics_connections").select("id, secrets, scopes, status").in("id", [...new Set(sources.map((s) => s.connection_id))]);
  const byId = new Map<string, Connection>((connections ?? []).map((c) => [c.id, c]));

  const arrived: Arrived[] = [];
  for (const source of due) {
    const connection = byId.get(source.connection_id);
    const keys = unseal<MetaKeys>(connection?.secrets);
    if (!connection || connection.status !== "active" || !keys?.user) continue;
    if (!(await claim(db, source.id))) continue;
    try {
      if (!canReadLeads(connection.scopes)) throw new ProviderError(LEADS_REFUSED, { status: 403 });
      const { parsed, skipped } = await readPage(keys, source);
      const got = await store(db, source.page_id, parsed);
      arrived.push(...got);
      out.skipped += skipped;
      refusedAt.delete(source.id);
      const newest = parsed.at(-1)?.createdAt;
      await db
        .from("lead_sources")
        .update({ synced_at: new Date().toISOString(), sync_started_at: null, sync_error: null, ...(newest && (!source.last_lead_at || newest > source.last_lead_at) ? { last_lead_at: newest } : {}) })
        .eq("id", source.id);
    } catch (e) {
      const known = e instanceof ProviderError;
      if (!known) console.error("[crm] meta leads", source.id, e);
      const message = known ? (e.status === 403 ? LEADS_REFUSED : e.message) : LEADS_FAILED;
      out.failed = message;
      refusedAt.set(source.id, Date.now());
      await db.from("lead_sources").update({ sync_started_at: null, ...(known && e.busy ? {} : { sync_error: message }) }).eq("id", source.id);
      if (known && e.expired) {
        const { data: turned } = await db.from("analytics_connections").update({ status: "expired", error: e.message }).eq("id", connection.id).eq("status", "active").select("id");
        if (turned?.length) await tellEnded(db).catch((err) => console.error("[crm] meta ended notice", err));
      }
    }
  }
  out.added = arrived.filter((a) => !a.again).length;
  out.again = arrived.length - out.added;
  await tell(db, arrived).catch((e) => console.error("[crm] meta lead notice", e));

  // What the ads cost: with the first sign-in that may read it.
  const tried = costsTried.get(agencyId) ?? 0;
  const ads = [...byId.values()].find((c) => c.status === "active" && c.scopes.includes(COSTS_NEED));
  const keys = unseal<MetaKeys>(ads?.secrets);
  if (keys?.user && (options.costs || arrived.length || Date.now() - tried > COSTS_MS)) {
    const [{ data: last }, { data: months }] = await Promise.all([
      db.from("lead_ads").select("updated_at").order("updated_at", { ascending: false }).limit(1).maybeSingle(),
      db.from("lead_ad_months").select("ad_id").limit(1),
    ]);
    const stale = !last || !months?.length || Date.now() - Date.parse(last.updated_at) > (options.costs || arrived.length ? 10 * 60_000 : COSTS_MS);
    if (stale && Date.now() - tried > 10 * 60_000) {
      costsTried.set(agencyId, Date.now());
      await readCosts(db, keys).catch((e) => {
        if (!(e instanceof ProviderError)) console.error("[crm] meta ad costs", e);
      });
    }
  }
  return out;
}

// Every studio with Pages feeding its CRM: every 15 minutes on a timer, and once a day with what
// the ads cost. Returns how many studios were read.
export async function syncAllLeads(options: { olderThan: number; costs?: boolean } = { olderThan: 30 * 60_000, costs: true }) {
  const { data } = await createPlatformClient().from("lead_sources").select("agency_id").eq("active", true).limit(1000);
  const agencies = [...new Set((data ?? []).map((s) => s.agency_id))];
  for (const agency of agencies) await syncLeads(agency, options).catch((e) => console.error("[crm] meta leads round", e));
  return agencies.length;
}

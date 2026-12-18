import "server-only";
import type { Db } from "@/lib/supabase/admin";
import { validZone } from "@/lib/analytics/time";
import { fullName } from "./types";
import { leadAdvice, type TipAd, type TipCall, type TipLead } from "./lead-tips";

// What CRM > Meta ads shows: the leads of the last 30 days with what became of them, the tips,
// the ads, and the newest leads.

const DAY = 86_400_000;

export type RecentLead = { id: string; leadId: string; name: string; status: string; form: string | null; ad: string | null; platform: "facebook" | "instagram" | null; at: string; firstCall: number | null; again: boolean };

const chunks = <T,>(items: T[], size: number) => Array.from({ length: Math.ceil(items.length / size) }, (_, i) => items.slice(i * size, i * size + size));

export async function metaBoard(db: Db, viewerId: string, now: number, lang: "en" | "fr") {
  const since = new Date(now - 30 * DAY).toISOString();
  const [{ data: rows }, { data: ads }, { data: calendar }, { data: pageZone }] = await Promise.all([
    db.from("meta_leads").select("id, lead_id, created_at, ad_id, ad_name, form_name, platform").gte("created_at", since).order("created_at", { ascending: false }).limit(5000),
    db.from("lead_ads").select("ad_id, name, campaign_name, status, currency, spend_7, spend_30, leads_7, leads_30"),
    db.from("seller_calendars").select("timezone").eq("profile_id", viewerId).maybeSingle(),
    db.from("analytics_accounts").select("timezone").is("client_id", null).neq("timezone", "UTC").limit(1).maybeSingle(),
  ]);
  const zone = validZone(calendar?.timezone ?? pageZone?.timezone ?? "America/Toronto");

  const leadIds = [...new Set((rows ?? []).map((r) => r.lead_id))];
  const contacts = new Map<string, { first_name: string; last_name: string | null; status: string; owner_id: string | null; follow_up_at: string | null }>();
  const calls: TipCall[] = [];
  for (const part of chunks(leadIds, 150)) {
    const [{ data: people }, { data: made }] = await Promise.all([
      db.from("leads").select("id, first_name, last_name, status, owner_id, follow_up_at").in("id", part),
      db.from("lead_calls").select("lead_id, outcome, called_at").in("lead_id", part).order("called_at").limit(5000),
    ]);
    for (const p of people ?? []) contacts.set(p.id, p);
    for (const c of made ?? []) calls.push({ leadId: c.lead_id, outcome: c.outcome, calledAt: c.called_at });
  }

  // One line per contact, from the first form they sent in the period (the ad that brought them).
  const first = new Map<string, NonNullable<typeof rows>[number]>();
  for (const r of rows ?? []) first.set(r.lead_id, r);
  const leads: TipLead[] = [];
  for (const [leadId, r] of first) {
    const c = contacts.get(leadId);
    if (!c) continue;
    leads.push({ id: leadId, name: fullName(c), status: c.status, ownerId: c.owner_id, at: r.created_at, followUpAt: c.follow_up_at, adId: r.ad_id, adName: r.ad_name, formName: r.form_name, platform: r.platform === "facebook" || r.platform === "instagram" ? r.platform : null });
  }
  // A contact's calls from before the form (someone already in the CRM) don't answer it.
  const at = new Map(leads.map((l) => [l.id, Date.parse(l.at) - 60_000]));
  const after = calls.filter((c) => Date.parse(c.calledAt) >= (at.get(c.leadId) ?? Infinity));
  const tipAds: TipAd[] = (ads ?? []).map((a) => ({ adId: a.ad_id, name: a.name, campaign: a.campaign_name, status: a.status, currency: a.currency, spend7: Number(a.spend_7), spend30: Number(a.spend_30), leads7: a.leads_7, leads30: a.leads_30 }));
  const advice = leadAdvice({ leads, calls: after, ads: tipAds, now, zone }, lang);

  const firstCallOf = new Map<string, string>();
  for (const c of after) if (!firstCallOf.has(c.leadId)) firstCallOf.set(c.leadId, c.calledAt);
  const sent = new Map<string, number>();
  for (const r of [...(rows ?? [])].reverse()) sent.set(r.lead_id, (sent.get(r.lead_id) ?? 0) + 1);
  const seen = new Map<string, number>();
  const recent: RecentLead[] = (rows ?? []).slice(0, 40).flatMap((r) => {
    const c = contacts.get(r.lead_id);
    if (!c) return [];
    // Newest first: a contact's earlier forms come after this one.
    const n = (seen.get(r.lead_id) ?? 0) + 1;
    seen.set(r.lead_id, n);
    const call = firstCallOf.get(r.lead_id);
    const firstCall = call && Date.parse(call) >= Date.parse(r.created_at) - 60_000 ? Math.max(0, (Date.parse(call) - Date.parse(r.created_at)) / 60_000) : null;
    return [{ id: r.id, leadId: r.lead_id, name: fullName(c), status: c.status, form: r.form_name, ad: r.ad_name, platform: r.platform === "facebook" || r.platform === "instagram" ? r.platform : null, at: r.created_at, firstCall, again: n < (sent.get(r.lead_id) ?? 1) }];
  });
  return { ...advice, recent, zone };
}

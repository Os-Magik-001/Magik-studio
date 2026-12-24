import "server-only";
import type { Database } from "@/lib/database.types";
import { l, type L } from "@/lib/i18n";
import { call, form, providerUrl } from "@/lib/analytics/http";
import { seal, unseal } from "@/lib/analytics/secrets";
import { contactById } from "@/lib/crm/data";
import { fullName, outcomeName } from "@/lib/crm/types";
import { scopedClient } from "@/lib/supabase/agency";
import { deliver } from "@/lib/notify";
import { readPreferences } from "@/lib/preferences";
import { companyOf, contactFields, dealFields, dealNote, problemOf, problemText, quoteStage, sourceText, zohoHosts, ZOHO_SCOPES, type ZohoProblem, type ZohoRegion } from "./zoho-shape";

// The studio's Zoho CRM: a studio manager makes a client at Zoho's API console, pastes its two
// values, and signs in once. From then on a contact that reaches the quote stage goes to Zoho as
// a contact, its company and a deal, for the invoicing that happens there.

export type ZohoLink = {
  region: ZohoRegion;
  clientId: string;
  clientSecret: string;
  refreshToken: string | null;
  accessToken: string | null;
  accessUntil: string | null;
  quoteStage: string | null;
  accountName: string | null;
  org: string | null;
};

export async function zohoLink(agencyId: string): Promise<ZohoLink | null> {
  const { data } = await scopedClient(agencyId).from("zoho_links").select("region, client_id, client_secret, refresh_token, access_token, access_until, quote_stage, account_name, org").maybeSingle();
  const clientSecret = unseal<string>(data?.client_secret);
  if (!data || !clientSecret) return null;
  return {
    region: data.region as ZohoRegion,
    clientId: data.client_id,
    clientSecret,
    refreshToken: unseal<string>(data.refresh_token),
    accessToken: unseal<string>(data.access_token),
    accessUntil: data.access_until,
    quoteStage: data.quote_stage,
    accountName: data.account_name,
    org: data.org,
  };
}

const tokenUrl = (region: ZohoRegion) => providerUrl(zohoHosts(region).accounts, "/oauth/v2/token");
type TokenAnswer = { access_token?: string; refresh_token?: string; expires_in?: number; error?: string };

// Does Zoho know this client? Its token address answers "invalid_client" to a wrong one, and
// complains about the code to a right one.
export async function checkZohoApp(region: ZohoRegion, clientId: string, secret: string): Promise<L | null> {
  if (!/^1000\.[A-Z0-9]{10,60}$/i.test(clientId)) return l("The Client ID starts with 1000. followed by letters and digits.", "Le Client ID commence par 1000. suivi de lettres et de chiffres.");
  if (!/^[A-Za-z0-9]{20,100}$/.test(secret)) return l("The Client Secret looks cut short. Copy all of it.", "Le Client Secret semble coupé. Copiez-le en entier.");
  try {
    const res = await call<TokenAnswer>(tokenUrl(region), { ...form({ grant_type: "authorization_code", client_id: clientId, client_secret: secret, redirect_uri: "https://localhost", code: "check" }), timeout: 15_000 });
    return res.body?.error === "invalid_client"
      ? l("Zoho doesn't know this client in this region. Check the region, then copy both values again.", "Zoho ne reconnaît pas ce client dans cette région. Vérifiez la région, puis recopiez les deux valeurs.")
      : null;
  } catch {
    return l("Couldn't reach Zoho to check. Try again in a minute.", "Impossible de joindre Zoho pour vérifier. Réessayez dans une minute.");
  }
}

export async function saveZohoApp(agencyId: string, app: { region: ZohoRegion; clientId: string; clientSecret: string }, by: string) {
  const { error } = await scopedClient(agencyId)
    .from("zoho_links")
    .upsert(
      { region: app.region, client_id: app.clientId, client_secret: seal(app.clientSecret), refresh_token: null, access_token: null, access_until: null, account_name: null, org: null, connected_at: null, updated_by: by },
      { onConflict: "agency_id" },
    );
  if (error) throw new Error(error.message);
}

export function zohoAuthorizeUrl(link: ZohoLink, redirectUri: string, state: string) {
  const q = new URLSearchParams({ scope: ZOHO_SCOPES, client_id: link.clientId, response_type: "code", access_type: "offline", prompt: "consent", redirect_uri: redirectUri, state });
  return `${providerUrl(zohoHosts(link.region).accounts, "/oauth/v2/auth")}?${q}`;
}

const keep = (agencyId: string, fields: Database["public"]["Tables"]["zoho_links"]["Update"]) => scopedClient(agencyId).from("zoho_links").update(fields).eq("agency_id", agencyId);

// The sign-in came back: its code becomes a lasting key, then the company's name and the deal
// stages are read so the manager can pick the one for quotes.
export async function connectZoho(agencyId: string, link: ZohoLink, code: string, redirectUri: string, by: string): Promise<L | null> {
  let res;
  try {
    res = await call<TokenAnswer>(tokenUrl(link.region), { ...form({ grant_type: "authorization_code", client_id: link.clientId, client_secret: link.clientSecret, redirect_uri: redirectUri, code }), timeout: 15_000 });
  } catch {
    return l("Couldn't reach Zoho. Try again in a minute.", "Impossible de joindre Zoho. Réessayez dans une minute.");
  }
  if (!res.body?.access_token || !res.body.refresh_token) {
    console.error("[zoho] connect", res.status, res.body?.error ?? "");
    return res.body?.error === "invalid_client"
      ? l("Zoho refused the client. Check the region and the two values in CRM › More › Zoho.", "Zoho a refusé le client. Vérifiez la région et les deux valeurs dans CRM › Plus › Zoho.")
      : l("Zoho didn't finish the sign-in. Try again.", "Zoho n'a pas terminé la connexion. Réessayez.");
  }
  const access = res.body.access_token;
  await keep(agencyId, {
    refresh_token: seal(res.body.refresh_token),
    access_token: seal(access),
    access_until: new Date(Date.now() + (res.body.expires_in ?? 3600) * 1000).toISOString(),
    connected_at: new Date().toISOString(),
    updated_by: by,
  });
  const fresh = { ...link, refreshToken: res.body.refresh_token, accessToken: access };
  const org = await zoho<{ org?: { company_name?: string; domain_name?: string }[] }>(agencyId, fresh, "GET", "/crm/v7/org").catch(() => null);
  const stages = await zohoStages(agencyId, fresh).catch(() => [] as string[]);
  const name = org?.body?.org?.[0]?.company_name ?? null;
  const domain = org?.body?.org?.[0]?.domain_name ?? null;
  await keep(agencyId, { account_name: name?.slice(0, 200) ?? null, org: domain && /^[A-Za-z0-9_-]{1,60}$/.test(domain) ? domain : null, quote_stage: quoteStage(stages, link.quoteStage) });
  return null;
}

export async function disconnectZoho(agencyId: string, link: ZohoLink | null) {
  if (link?.refreshToken) await call(`${providerUrl(zohoHosts(link.region).accounts, "/oauth/v2/token/revoke")}?${new URLSearchParams({ token: link.refreshToken })}`, { method: "POST", timeout: 10_000 }).catch(() => null);
  await scopedClient(agencyId).from("zoho_links").delete().eq("agency_id", agencyId);
}

// A pass for the next hour: the one kept while it lasts (Zoho limits how often one is asked for).
async function accessToken(agencyId: string, link: ZohoLink, renew = false): Promise<string | null> {
  if (!renew && link.accessToken && link.accessUntil && Date.parse(link.accessUntil) > Date.now() + 60_000) return link.accessToken;
  if (!link.refreshToken) return null;
  const res = await call<TokenAnswer>(tokenUrl(link.region), { ...form({ grant_type: "refresh_token", client_id: link.clientId, client_secret: link.clientSecret, refresh_token: link.refreshToken }), timeout: 15_000 });
  if (!res.body?.access_token) {
    console.error("[zoho] refresh", res.status, res.body?.error ?? "");
    return null;
  }
  link.accessToken = res.body.access_token;
  link.accessUntil = new Date(Date.now() + (res.body.expires_in ?? 3600) * 1000).toISOString();
  await keep(agencyId, { access_token: seal(link.accessToken), access_until: link.accessUntil });
  return link.accessToken;
}

class SignedOut extends Error {}

async function zoho<T>(agencyId: string, link: ZohoLink, method: string, path: string, body?: unknown): Promise<{ status: number; body: T | null }> {
  for (const renew of [false, true]) {
    const token = await accessToken(agencyId, link, renew);
    if (!token) throw new SignedOut();
    const res = await call<T & { code?: string }>(providerUrl(zohoHosts(link.region).api, path), {
      method,
      headers: { authorization: `Zoho-oauthtoken ${token}`, ...(body ? { "content-type": "application/json" } : {}) },
      body: body ? JSON.stringify(body) : undefined,
      timeout: 20_000,
    });
    if (res.status === 401 && !renew) continue;
    if (res.status === 401) throw new SignedOut();
    return { status: res.status, body: res.body };
  }
  throw new SignedOut();
}

// The deal stages of the studio's Zoho, as its own list names them.
export async function zohoStages(agencyId: string, link?: ZohoLink | null): Promise<string[]> {
  const z = link ?? (await zohoLink(agencyId));
  if (!z?.refreshToken) return [];
  const res = await zoho<{ fields?: { api_name?: string; pick_list_values?: { actual_value?: string; display_value?: string }[] }[] }>(agencyId, z, "GET", "/crm/v7/settings/fields?module=Deals");
  const stage = res.body?.fields?.find((f) => f.api_name === "Stage");
  return [...new Set((stage?.pick_list_values ?? []).map((v) => v.actual_value ?? v.display_value ?? "").filter(Boolean))];
}

type Item = { code?: string; status?: string; details?: { id?: string; api_name?: string } };
type Written = { data?: Item[] } & Item;

// One record written: its id, or what Zoho said about it.
function written(res: { status: number; body: Written | null }): { id: string } | { problem: ZohoProblem } {
  const item = res.body?.data?.[0] ?? res.body ?? null;
  if (item?.status === "success" && item.details?.id) return { id: item.details.id };
  return { problem: problemOf(item) };
}

export const zohoRecordUrl = (link: Pick<ZohoLink, "region" | "org">, dealId: string) => `${zohoHosts(link.region).crm}/crm/${link.org ? `${link.org}/` : ""}tab/Potentials/${dealId}`;

// A contact at the quote stage, into Zoho: the company, the person, then the deal with a note of
// what the calls said. Sent again, the same records are brought up to date.
export async function sendToZoho(agencyId: string, leadId: string, lang: "en" | "fr"): Promise<{ dealId: string } | { problem: ZohoProblem }> {
  const db = scopedClient(agencyId);
  const [link, contact, { data: lead }] = await Promise.all([zohoLink(agencyId), contactById(db, leadId), db.from("leads").select("zoho_contact_id, zoho_deal_id").eq("id", leadId).maybeSingle()]);
  const fail = async (problem: ZohoProblem) => {
    await db.from("leads").update({ zoho_problem: problem }).eq("id", leadId);
    return { problem };
  };
  if (!contact || !lead) return { problem: "refused:NOT_FOUND" };
  if (!link?.refreshToken) return fail("not_linked");
  if (!link.quoteStage) return fail("no_stage");
  const shape = { firstName: contact.firstName, lastName: contact.lastName, business: contact.business, email: contact.email, phone: contact.phone, notes: contact.notes, valueCents: contact.valueCents };
  try {
    const company = companyOf(shape);
    let account: string | null = null;
    if (company) {
      const got = written(await zoho<Written>(agencyId, link, "POST", "/crm/v7/Accounts/upsert", { data: [{ Account_Name: company }], duplicate_check_fields: ["Account_Name"] }));
      if ("problem" in got) return fail(got.problem);
      account = got.id;
    }
    const person = contactFields(shape, account);
    const wrote = lead.zoho_contact_id
      ? await zoho<Written>(agencyId, link, "PUT", "/crm/v7/Contacts", { data: [{ id: lead.zoho_contact_id, ...person }] })
      : contact.email
        ? await zoho<Written>(agencyId, link, "POST", "/crm/v7/Contacts/upsert", { data: [person], duplicate_check_fields: ["Email"] })
        : await zoho<Written>(agencyId, link, "POST", "/crm/v7/Contacts", { data: [person] });
    const who = written(wrote);
    if ("problem" in who) return fail(who.problem);
    const deal = dealFields(shape, { contact: who.id, account }, link.quoteStage, new Date());
    // A deal already there keeps the stage it has reached in Zoho: only its amount is brought up
    // to date.
    const made = lead.zoho_deal_id
      ? deal.Amount
        ? written(await zoho<Written>(agencyId, link, "PUT", "/crm/v7/Deals", { data: [{ id: lead.zoho_deal_id, Amount: deal.Amount, Contact_Name: deal.Contact_Name }] }))
        : { id: lead.zoho_deal_id }
      : written(await zoho<Written>(agencyId, link, "POST", "/crm/v7/Deals", { data: [deal] }));
    if ("problem" in made) return fail(made.problem);
    // A first send leaves a note of what happened before.
    if (!lead.zoho_deal_id) {
      const [{ data: calls }, { data: placed }, { count: emails }, { count: texts }] = await Promise.all([
        db.from("lead_calls").select("called_at, outcome, notes, phone_call_id").eq("lead_id", leadId).order("called_at", { ascending: false }).limit(8),
        db.from("phone_calls").select("id, created_at, summary").eq("lead_id", leadId).not("summary", "is", null).order("created_at", { ascending: false }).limit(8),
        db.from("lead_emails").select("id", { count: "exact", head: true }).eq("lead_id", leadId),
        db.from("lead_messages").select("id", { count: "exact", head: true }).eq("lead_id", leadId),
      ]);
      const summaryOf = new Map((placed ?? []).map((p) => [p.id, p.summary]));
      const logged = new Set((calls ?? []).map((c) => c.phone_call_id));
      // The calls written down, and the recorded ones nobody wrote down yet.
      const told = [
        ...(calls ?? []).map((c) => ({ at: c.called_at, outcome: outcomeName(c.outcome)[lang], summary: (c.phone_call_id && summaryOf.get(c.phone_call_id)) || null, notes: c.notes })),
        ...(placed ?? []).filter((p) => !logged.has(p.id)).map((p) => ({ at: p.created_at, outcome: lang === "fr" ? "Appel enregistré" : "Recorded call", summary: p.summary, notes: null })),
      ].sort((x, y) => y.at.localeCompare(x.at));
      const note = dealNote(
        {
          source: sourceText(contact.source, contact.fromQuiz, lang),
          calls: told,
          emails: emails ?? 0,
          texts: texts ?? 0,
        },
        lang,
      );
      await zoho(agencyId, link, "POST", `/crm/v7/Deals/${made.id}/Notes`, { data: [{ Note_Title: lang === "fr" ? `Historique de ${fullName({ first_name: contact.firstName, last_name: contact.lastName })}` : `History of ${fullName({ first_name: contact.firstName, last_name: contact.lastName })}`, Note_Content: note }] }).catch(() => null);
    }
    await db.from("leads").update({ zoho_contact_id: who.id, zoho_deal_id: made.id, zoho_sent_at: new Date().toISOString(), zoho_problem: null }).eq("id", leadId);
    return { dealId: made.id };
  } catch (e) {
    if (e instanceof SignedOut) return fail("signed_out");
    console.error("[zoho] send", e instanceof Error ? e.message.slice(0, 200) : e);
    return fail("unreachable");
  }
}

// A contact moved to the quote stage: sent to Zoho, and the studio managers told when it didn't
// go (each in their own language). Nothing is said while Zoho isn't linked at all.
export async function sendOnQuote(agencyId: string, leadId: string) {
  const db = scopedClient(agencyId);
  const { data: link } = await db.from("zoho_links").select("connected_at").maybeSingle();
  if (!link?.connected_at) return;
  const { data: managers } = await db.from("profiles").select("id, preferences").eq("role", "admin").is("paused_at", null);
  const first = readPreferences(managers?.[0]?.preferences).lang ?? "fr";
  const sent = await sendToZoho(agencyId, leadId, first);
  if (!("problem" in sent) || !managers?.length) return;
  const contact = await contactById(db, leadId);
  const name = contact ? fullName({ first_name: contact.firstName, last_name: contact.lastName }) : "";
  await deliver(
    managers.map((m) => {
      const lang = readPreferences(m.preferences).lang ?? "fr";
      return { user_id: m.id, kind: "crm_zoho", title: (lang === "fr" ? `Pas envoyé dans Zoho : ${name}` : `Didn't reach Zoho: ${name}`).slice(0, 200), body: problemText(sent.problem)[lang].slice(0, 300) };
    }),
  ).catch((e) => console.error("[zoho] tell", e));
}

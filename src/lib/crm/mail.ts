import "server-only";
import { l, type L } from "@/lib/i18n";
import { call, form, providerUrl } from "@/lib/analytics/http";
import { seal, unseal } from "@/lib/analytics/secrets";
import { deliver } from "@/lib/notify";
import { readPreferences } from "@/lib/preferences";
import { scopedClient } from "@/lib/supabase/agency";
import { keptEmail, mailProblem, MAIL_SCOPES, MESSAGE_FIELDS, type GraphMessage, type KeptEmail } from "./mail-shape";

// Emails with contacts, read from each person's own Microsoft 365 mailbox. A studio manager
// registers an app once in the studio's Microsoft 365 (Entra ID) and pastes its three values;
// then each person signs in with their own mailbox. What they exchange with a CRM contact is
// copied into the contact's file, and they can write to a contact from there.

export type MailApp = { tenantId: string; clientId: string; secret: string };
export type Mailbox = { userId: string; address: string; refreshToken: string; accessToken: string | null; accessUntil: string | null; readUntil: string | null; problem: string | null };

const GUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const login = (tenant: string, path: string) => providerUrl("login.microsoftonline.com", `/${tenant}/oauth2/v2.0/${path}`);
const graph = (path: string) => providerUrl("graph.microsoft.com", `/v1.0${path}`);
// Ids that stay the same when a message moves (a draft sent, a mail filed).
const PREFER = 'outlook.body-content-type="text", IdType="ImmutableId"';

export async function mailApp(agencyId: string): Promise<MailApp | null> {
  const { data } = await scopedClient(agencyId).from("mail_apps").select("tenant_id, client_id, client_secret").maybeSingle();
  const secret = unseal<string>(data?.client_secret);
  return data && secret ? { tenantId: data.tenant_id, clientId: data.client_id, secret } : null;
}

type TokenAnswer = { access_token?: string; refresh_token?: string; expires_in?: number; error?: string; error_description?: string };

// Does Microsoft know this app, in this directory, with this secret? An app may always ask a
// token for itself: Microsoft answers that, or says which of the three is wrong.
export async function checkMailApp(app: MailApp): Promise<L | null> {
  if (!GUID.test(app.tenantId)) return l("The Directory (tenant) ID looks like 8-4-4-4-12 letters and digits.", "L'ID de l'annuaire (locataire) ressemble à 8-4-4-4-12 lettres et chiffres.");
  if (!GUID.test(app.clientId)) return l("The Application (client) ID looks like 8-4-4-4-12 letters and digits.", "L'ID d'application (client) ressemble à 8-4-4-4-12 lettres et chiffres.");
  if (GUID.test(app.secret)) return l("That's the secret's ID. Copy its Value instead.", "C'est l'ID du secret. Copiez plutôt sa Valeur.");
  if (app.secret.length < 20 || /\s/.test(app.secret)) return l("The secret's Value looks cut short. Copy all of it.", "La Valeur du secret semble coupée. Copiez-la en entier.");
  try {
    const res = await call<TokenAnswer>(login(app.tenantId, "token"), { ...form({ client_id: app.clientId, client_secret: app.secret, grant_type: "client_credentials", scope: "https://graph.microsoft.com/.default" }), timeout: 15_000 });
    return res.body?.access_token ? null : mailProblem(res.body?.error, res.body?.error_description);
  } catch {
    return l("Couldn't reach Microsoft to check. Try again in a minute.", "Impossible de joindre Microsoft pour vérifier. Réessayez dans une minute.");
  }
}

export async function saveMailApp(agencyId: string, app: MailApp, by: string) {
  const { error } = await scopedClient(agencyId).from("mail_apps").upsert({ tenant_id: app.tenantId, client_id: app.clientId, client_secret: seal(app.secret), updated_by: by }, { onConflict: "agency_id" });
  if (error) throw new Error(error.message);
}

export function mailAuthorizeUrl(app: MailApp, redirectUri: string, state: string, email?: string | null) {
  const q = new URLSearchParams({ client_id: app.clientId, response_type: "code", redirect_uri: redirectUri, response_mode: "query", scope: MAIL_SCOPES, state, prompt: "select_account", ...(email ? { login_hint: email } : {}) });
  return `${login(app.tenantId, "authorize")}?${q}`;
}

// The sign-in came back: the mailbox is kept, and its mail of the last 60 days is read over the
// next few minutes.
export async function connectMailbox(agencyId: string, userId: string, app: MailApp, code: string, redirectUri: string): Promise<L | null> {
  let res;
  try {
    res = await call<TokenAnswer>(login(app.tenantId, "token"), { ...form({ client_id: app.clientId, client_secret: app.secret, grant_type: "authorization_code", code, redirect_uri: redirectUri, scope: MAIL_SCOPES }), timeout: 15_000 });
  } catch {
    return l("Couldn't reach Microsoft. Try again in a minute.", "Impossible de joindre Microsoft. Réessayez dans une minute.");
  }
  if (!res.body?.access_token || !res.body.refresh_token) {
    console.error("[mail] connect", res.status, res.body?.error ?? "", (res.body?.error_description ?? "").slice(0, 160));
    return mailProblem(res.body?.error, res.body?.error_description);
  }
  const me = await call<{ mail?: string | null; userPrincipalName?: string }>(graph("/me?$select=mail,userPrincipalName"), { headers: { authorization: `Bearer ${res.body.access_token}` }, timeout: 15_000 }).catch(() => null);
  const address = (me?.body?.mail || me?.body?.userPrincipalName || "").trim().toLowerCase();
  if (!address.includes("@")) return l("Microsoft didn't say which mailbox this is. Try again.", "Microsoft n'a pas indiqué de quelle boîte il s'agit. Réessayez.");
  const { error } = await scopedClient(agencyId)
    .from("mail_boxes")
    .upsert(
      {
        user_id: userId,
        address: address.slice(0, 320),
        refresh_token: seal(res.body.refresh_token),
        access_token: seal(res.body.access_token),
        access_until: new Date(Date.now() + (res.body.expires_in ?? 3600) * 1000).toISOString(),
        read_until: new Date(Date.now() - 60 * 86_400_000).toISOString(),
        problem: null,
        problem_at: null,
      },
      { onConflict: "user_id" },
    );
  return error ? l("Couldn't save the mailbox. Try again.", "Impossible d'enregistrer la boîte. Réessayez.") : null;
}

const boxFrom = (row: { user_id: string; address: string; refresh_token: string; access_token: string | null; access_until: string | null; read_until: string | null; problem: string | null }): Mailbox | null => {
  const refreshToken = unseal<string>(row.refresh_token);
  return refreshToken ? { userId: row.user_id, address: row.address, refreshToken, accessToken: unseal<string>(row.access_token), accessUntil: row.access_until, readUntil: row.read_until, problem: row.problem } : null;
};
const BOX = "user_id, address, refresh_token, access_token, access_until, read_until, problem";

export async function mailboxOf(agencyId: string, userId: string): Promise<Mailbox | null> {
  const { data } = await scopedClient(agencyId).from("mail_boxes").select(BOX).eq("user_id", userId).maybeSingle();
  return data ? boxFrom(data) : null;
}

export async function disconnectMailbox(agencyId: string, userId: string) {
  await scopedClient(agencyId).from("mail_boxes").delete().eq("user_id", userId);
}

class SignedOut extends Error {}

// The sign-in has ended (a password changed, the access withdrawn): kept as the box's problem,
// and its owner told once.
async function signedOut(agencyId: string, box: Mailbox) {
  if (box.problem) return;
  const db = scopedClient(agencyId);
  await db.from("mail_boxes").update({ problem: "signed_out", problem_at: new Date().toISOString(), access_token: null }).eq("user_id", box.userId);
  box.problem = "signed_out";
  const { data: p } = await db.from("profiles").select("preferences").eq("id", box.userId).maybeSingle();
  const fr = (readPreferences(p?.preferences).lang ?? "fr") === "fr";
  await deliver([{ user_id: box.userId, kind: "crm_mail_ended", title: fr ? "Votre boîte Outlook n'est plus reliée au CRM" : "Your Outlook mailbox is no longer linked to the CRM", body: fr ? "Reconnectez-la dans CRM › Plus › Courriels." : "Connect it again in CRM › More › Emails." }]).catch(() => null);
}

async function accessToken(agencyId: string, app: MailApp, box: Mailbox, renew = false): Promise<string> {
  if (!renew && box.accessToken && box.accessUntil && Date.parse(box.accessUntil) > Date.now() + 60_000) return box.accessToken;
  const res = await call<TokenAnswer>(login(app.tenantId, "token"), { ...form({ client_id: app.clientId, client_secret: app.secret, grant_type: "refresh_token", refresh_token: box.refreshToken, scope: MAIL_SCOPES }), timeout: 15_000 });
  if (!res.body?.access_token) {
    console.error("[mail] refresh", res.status, res.body?.error ?? "", (res.body?.error_description ?? "").slice(0, 160));
    if (res.body?.error === "invalid_grant") {
      await signedOut(agencyId, box);
      throw new SignedOut();
    }
    throw new Error("refresh");
  }
  box.accessToken = res.body.access_token;
  box.accessUntil = new Date(Date.now() + (res.body.expires_in ?? 3600) * 1000).toISOString();
  // Microsoft hands a new lasting key with each pass: the newest is kept.
  if (res.body.refresh_token) box.refreshToken = res.body.refresh_token;
  await scopedClient(agencyId)
    .from("mail_boxes")
    .update({ access_token: seal(box.accessToken), access_until: box.accessUntil, refresh_token: seal(box.refreshToken), problem: null, problem_at: null })
    .eq("user_id", box.userId);
  return box.accessToken;
}

async function graphCall<T>(agencyId: string, app: MailApp, box: Mailbox, url: string, init: { method?: string; body?: unknown } = {}): Promise<{ status: number; body: T | null }> {
  for (const renew of [false, true]) {
    const token = await accessToken(agencyId, app, box, renew);
    const res = await call<T>(url, {
      method: init.method ?? "GET",
      headers: { authorization: `Bearer ${token}`, prefer: PREFER, ...(init.body ? { "content-type": "application/json" } : {}) },
      body: init.body ? JSON.stringify(init.body) : undefined,
      timeout: 20_000,
    });
    if (res.status === 401 && !renew) continue;
    return { status: res.status, body: res.body };
  }
  return { status: 401, body: null };
}

// Messages kept against the contacts they're about (one row per contact; the same email from two
// teammates' mailboxes is kept once).
async function keep(agencyId: string, box: Mailbox, emails: KeptEmail[]) {
  const addresses = [...new Set(emails.flatMap((e) => e.others))];
  if (!addresses.length) return 0;
  const db = scopedClient(agencyId);
  const contacts: { id: string; email: string | null }[] = [];
  for (let i = 0; i < addresses.length; i += 100) {
    const { data } = await db.from("leads").select("id, email").in("email", addresses.slice(i, i + 100));
    contacts.push(...(data ?? []));
  }
  const byAddress = new Map(contacts.filter((c) => c.email).map((c) => [c.email!.toLowerCase(), c.id]));
  const rows = emails.flatMap((e) =>
    [...new Set(e.others.map((a) => byAddress.get(a)).filter((id): id is string => !!id))].map((leadId) => ({
      lead_id: leadId,
      user_id: box.userId,
      direction: e.direction,
      internet_id: e.internetId,
      message_id: e.messageId,
      from_address: e.from,
      to_addresses: e.to,
      subject: e.subject,
      body: e.body,
      attachments: e.attachments,
      link: e.link,
      sent_at: e.sentAt,
    })),
  );
  if (!rows.length) return 0;
  // An email sent from the file is already there under its message's id.
  const ids = [...new Set(rows.map((r) => r.message_id).filter((id): id is string => !!id))];
  const { data: known } = ids.length ? await db.from("lead_emails").select("lead_id, message_id").in("message_id", ids) : { data: [] };
  const seen = new Set((known ?? []).map((k) => `${k.lead_id}|${k.message_id}`));
  const fresh = rows.filter((r) => !r.message_id || !seen.has(`${r.lead_id}|${r.message_id}`));
  if (!fresh.length) return 0;
  const { error } = await db.from("lead_emails").upsert(fresh, { onConflict: "lead_id,internet_id", ignoreDuplicates: true });
  if (error) console.error("[mail] keep", error.message);
  return fresh.length;
}

type Page = { value?: GraphMessage[]; "@odata.nextLink"?: string };

// A person's new mail since the last look, a few pages at a time: what concerns a contact is
// kept. The first look goes back 60 days, a little more at each turn.
export async function readMailbox(agencyId: string, userId: string): Promise<number> {
  const [app, box] = await Promise.all([mailApp(agencyId), mailboxOf(agencyId, userId)]);
  if (!app || !box || box.problem === "signed_out") return 0;
  const since = box.readUntil ?? new Date(Date.now() - 60 * 86_400_000).toISOString();
  let url: string | undefined = graph(`/me/messages?${new URLSearchParams({ $filter: `receivedDateTime ge ${since}`, $orderby: "receivedDateTime asc", $top: "50", $select: MESSAGE_FIELDS })}`);
  let kept = 0;
  let last = since;
  try {
    for (let page = 0; url && page < 6; page++) {
      const res: { status: number; body: Page | null } = await graphCall<Page>(agencyId, app, box, url);
      if (res.status !== 200 || !res.body) break;
      const messages = res.body.value ?? [];
      kept += await keep(agencyId, box, messages.map((m) => keptEmail(m, box.address)).filter((e): e is KeptEmail => !!e));
      for (const m of messages) if (m.receivedDateTime && m.receivedDateTime > last) last = m.receivedDateTime;
      // Microsoft gives its next page as a whole address.
      const next: string | undefined = res.body["@odata.nextLink"];
      url = next ? providerUrl("graph.microsoft.com", new URL(next).pathname + new URL(next).search) : undefined;
    }
  } catch (e) {
    if (!(e instanceof SignedOut)) console.error("[mail] read", e instanceof Error ? e.message.slice(0, 200) : e);
  }
  if (last !== since) await scopedClient(agencyId).from("mail_boxes").update({ read_until: last }).eq("user_id", userId);
  return kept;
}

// A contact's file is opened: every teammate's mailbox is searched for their address (at most
// every ten minutes), so older emails show up too.
export async function searchContactMail(agencyId: string, leadId: string, force = false) {
  const db = scopedClient(agencyId);
  const [{ data: lead }, app] = await Promise.all([db.from("leads").select("email, mail_read_at").eq("id", leadId).maybeSingle(), mailApp(agencyId)]);
  if (!lead?.email || !app) return;
  if (!force && lead.mail_read_at && Date.now() - Date.parse(lead.mail_read_at) < 10 * 60_000) return;
  await db.from("leads").update({ mail_read_at: new Date().toISOString() }).eq("id", leadId);
  const { data: rows } = await db.from("mail_boxes").select(BOX).is("problem", null);
  const query = new URLSearchParams({ $search: `"participants:${lead.email}"`, $top: "25", $select: MESSAGE_FIELDS });
  await Promise.all(
    (rows ?? []).map(async (row) => {
      const box = boxFrom(row);
      if (!box) return;
      try {
        const res = await graphCall<Page>(agencyId, app, box, graph(`/me/messages?${query}`));
        const emails = (res.body?.value ?? []).map((m) => keptEmail(m, box.address)).filter((e): e is KeptEmail => !!e);
        await keep(agencyId, box, emails);
      } catch (e) {
        if (!(e instanceof SignedOut)) console.error("[mail] search", e instanceof Error ? e.message.slice(0, 200) : e);
      }
    }),
  );
}

// An email written in the contact's file, sent from the writer's own mailbox (it shows in their
// Sent Items) and kept in the file at once.
export async function sendMail(agencyId: string, userId: string, leadId: string, to: string, subject: string, text: string): Promise<L | null> {
  const [app, box] = await Promise.all([mailApp(agencyId), mailboxOf(agencyId, userId)]);
  if (!app || !box) return l("Connect your Outlook mailbox first (CRM › More › Emails).", "Connectez d'abord votre boîte Outlook (CRM › Plus › Courriels).");
  try {
    const draft = await graphCall<GraphMessage>(agencyId, app, box, graph("/me/messages"), { method: "POST", body: { subject, body: { contentType: "Text", content: text }, toRecipients: [{ emailAddress: { address: to } }] } });
    if (draft.status !== 201 || !draft.body?.id) {
      console.error("[mail] draft", draft.status);
      return l("Outlook refused the email. Try again.", "Outlook a refusé le courriel. Réessayez.");
    }
    const sent = await graphCall(agencyId, app, box, graph(`/me/messages/${encodeURIComponent(draft.body.id)}/send`), { method: "POST" });
    if (sent.status !== 202) {
      console.error("[mail] send", sent.status);
      return l("Outlook didn't send the email. It's in your Drafts.", "Outlook n'a pas envoyé le courriel. Il est dans vos Brouillons.");
    }
    const kept = keptEmail({ ...draft.body, isDraft: false, from: { emailAddress: { address: box.address } }, sentDateTime: new Date().toISOString() }, box.address);
    if (kept) {
      await scopedClient(agencyId)
        .from("lead_emails")
        .upsert(
          { lead_id: leadId, user_id: userId, direction: "out", internet_id: kept.internetId, message_id: kept.messageId, from_address: box.address, to_addresses: [to], subject: kept.subject, body: kept.body, attachments: 0, link: kept.link, sent_at: kept.sentAt },
          { onConflict: "lead_id,internet_id", ignoreDuplicates: true },
        );
    }
    return null;
  } catch (e) {
    if (e instanceof SignedOut) return l("Your mailbox's sign-in has ended. Connect it again in CRM › More › Emails.", "La connexion à votre boîte a pris fin. Reconnectez-la dans CRM › Plus › Courriels.");
    console.error("[mail] send", e instanceof Error ? e.message.slice(0, 200) : e);
    return l("Couldn't reach Outlook. Try again in a minute.", "Impossible de joindre Outlook. Réessayez dans une minute.");
  }
}

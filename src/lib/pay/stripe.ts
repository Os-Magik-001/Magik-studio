import "server-only";
import { l, type L } from "@/lib/i18n";
import { call, providerUrl } from "@/lib/analytics/http";
import { seal, unseal } from "@/lib/analytics/secrets";
import { scopedClient } from "@/lib/supabase/agency";
import { readKey } from "./shape";
import { flat, type Fields } from "./wire";

// A studio's Stripe account, linked once by a manager (Onboarding, Payments): they paste one key,
// and the app sets the rest up at Stripe itself (where it says how a payment went). The money goes
// from the client's bank to the studio's own account; it never passes through here.

// The version of Stripe's API these requests are written for, whatever the account's own.
const VERSION = "2026-12-16.endive";
const EVENTS = ["checkout.session.completed", "checkout.session.expired", "payment_intent.succeeded", "payment_intent.payment_failed", "payment_method.automatically_updated", "payment_method.updated", "payment_method.detached", "charge.refunded", "charge.dispute.created"];

export type StripeLink = { key: string; live: boolean; accountName: string | null; webhookId: string | null; webhookSecret: string | null; cardRequired: boolean };

export async function stripeLink(agencyId: string): Promise<StripeLink | null> {
  const { data } = await scopedClient(agencyId).from("stripe_links").select("secret_key, live, account_name, webhook_id, webhook_secret, card_required").maybeSingle();
  const key = unseal<string>(data?.secret_key);
  if (!data || !key) return null;
  return { key, live: data.live, accountName: data.account_name, webhookId: data.webhook_id, webhookSecret: unseal<string>(data.webhook_secret), cardRequired: data.card_required };
}

// ---------------------------------------------------------------- Stripe's side

export type StripeError = { type?: string; code?: string; decline_code?: string; message?: string; payment_intent?: { id: string } };
type Answer<T> = { ok: boolean; status: number; body: (T & { error?: StripeError }) | null };

// `once`: the request's own name. Sent again under the same name, Stripe gives its first answer
// back instead of doing it twice.
export function stripe<T>(key: string, path: string, options: { fields?: Fields; method?: "GET" | "POST" | "DELETE"; once?: string; timeout?: number } = {}): Promise<Answer<T>> {
  const method = options.method ?? (options.fields ? "POST" : "GET");
  return call(providerUrl("api.stripe.com", `/v1${path}`), {
    method,
    headers: {
      authorization: `Bearer ${key}`,
      "stripe-version": VERSION,
      ...(method === "POST" ? { "content-type": "application/x-www-form-urlencoded" } : {}),
      ...(options.once ? { "idempotency-key": options.once } : {}),
    },
    body: method === "POST" ? new URLSearchParams(flat(options.fields ?? {})).toString() : undefined,
    timeout: options.timeout ?? 20_000,
  });
}

// For the server's log: never the key, never the person.
export const logged = (where: string, res: { status: number; body: { error?: StripeError } | null }) =>
  console.error("[pay]", where, res.status, res.body?.error?.type ?? "", res.body?.error?.code ?? "", (res.body?.error?.message ?? "").replace(/(sk|rk)_[a-z]+_\S+/g, "key").slice(0, 200));

export const UNREACHED = l("Couldn't reach Stripe. Try again in a minute.", "Impossible de joindre Stripe. Réessayez dans une minute.");
const NO_RIGHT = l("This key isn't allowed to take payments. Create one with “Full access (except sensitive permissions)”.", "Cette clé n'a pas le droit de prendre des paiements. Créez-en une avec « Full access (except sensitive permissions) ».");

// Does the key open what the app needs? An empty request to a page that writes is refused for what
// is missing (400), or because the key may not write there (403): either way nothing is made.
async function problemWith(key: string): Promise<L | null> {
  const [customers, methods, sessions, intents] = await Promise.all([
    stripe(key, "/customers?limit=1"),
    stripe(key, "/setup_intents?limit=1"),
    stripe(key, "/checkout/sessions", { fields: {} }),
    stripe(key, "/payment_intents", { fields: {} }),
  ]);
  const all = [customers, methods, sessions, intents];
  if (all.some((r) => r.status === 401)) return l("Stripe doesn't know this key. Copy all of it again.", "Stripe ne reconnaît pas cette clé. Recopiez-la en entier.");
  if (all.some((r) => r.status === 403)) return NO_RIGHT;
  if (!customers.ok || !methods.ok) {
    logged("check", customers.ok ? methods : customers);
    return UNREACHED;
  }
  return null;
}

type Account = { settings?: { dashboard?: { display_name?: string | null } }; business_profile?: { name?: string | null }; charges_enabled?: boolean };

// The account's name, and whether Stripe lets it take payments yet. A limited key may not be
// allowed to ask: then nothing is said about it.
export async function accountState(key: string): Promise<{ name: string | null; ready: boolean | null }> {
  try {
    const { ok, body } = await stripe<Account>(key, "/account", { timeout: 5_000 });
    if (!ok || !body) return { name: null, ready: null };
    return { name: (body.settings?.dashboard?.display_name || body.business_profile?.name || "").slice(0, 200) || null, ready: body.charges_enabled ?? null };
  } catch {
    return { name: null, ready: null };
  }
}

// Links the account. Cards kept under another account can't be charged with this one: changing
// account means unlinking the first one, and the clients give their card again.
export async function connectStripe(agencyId: string, key: string, origin: string, by: string): Promise<L | null> {
  const read = readKey(key);
  if ("problem" in read) return read.problem;
  const db = scopedClient(agencyId);
  try {
    const problem = await problemWith(key);
    if (problem) return problem;
    const old = await stripeLink(agencyId);
    const { data: known } = await db.from("client_cards").select("customer_id").eq("live", read.live).not("customer_id", "is", null).limit(1).maybeSingle();
    // Only another account says it never heard of this customer.
    const otherAccount = !!known && (await stripe(key, `/customers/${known.customer_id}`)).status === 404;
    if (otherAccount && old?.live === read.live) return l("This key belongs to another Stripe account. To change accounts, unlink Stripe first: your clients will have to give their card again.", "Cette clé vient d'un autre compte Stripe. Pour changer de compte, déliez d'abord Stripe : vos clients devront redonner leur carte.");
    const hook = await stripe<{ id: string; secret: string }>(key, "/webhook_endpoints", {
      fields: { url: `${origin}/api/pay/hook?studio=${agencyId}`, api_version: VERSION, enabled_events: EVENTS, description: "Client cards and invoices" },
    });
    if (!hook.ok || !hook.body?.secret) {
      logged("webhook", hook);
      return hook.status === 403 ? NO_RIGHT : l("Stripe wouldn't let the app follow the payments. Try again in a minute.", "Stripe n'a pas laissé l'app suivre les paiements. Réessayez dans une minute.");
    }
    const { error } = await db.from("stripe_links").upsert(
      { agency_id: agencyId, secret_key: seal(key), live: read.live, account_name: (await accountState(key)).name, webhook_id: hook.body.id, webhook_secret: seal(hook.body.secret), updated_by: by },
      { onConflict: "agency_id" },
    );
    if (error) {
      console.error("[pay] link", error.message);
      await stripe(key, `/webhook_endpoints/${hook.body.id}`, { method: "DELETE" }).catch(() => null);
      return l("Couldn't save the key. Try again.", "Impossible d'enregistrer la clé. Réessayez.");
    }
    if (otherAccount) await db.from("client_cards").delete().eq("live", read.live);
    if (old?.webhookId) await stripe(old.key, `/webhook_endpoints/${old.webhookId}`, { method: "DELETE" }).catch(() => null);
    return null;
  } catch (e) {
    console.error("[pay] connect", e instanceof Error ? e.message : e);
    return UNREACHED;
  }
}

// Takes the account out of the app. What it holds (customers, payments) stays the studio's.
export async function disconnectStripe(agencyId: string) {
  const link = await stripeLink(agencyId);
  if (link?.webhookId) await stripe(link.key, `/webhook_endpoints/${link.webhookId}`, { method: "DELETE" }).catch(() => null);
  const { error } = await scopedClient(agencyId).from("stripe_links").delete().eq("agency_id", agencyId);
  return !error;
}

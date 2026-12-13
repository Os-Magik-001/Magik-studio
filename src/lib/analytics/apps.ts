import "server-only";
import { l, type L } from "@/lib/i18n";
import { scopedClient } from "@/lib/supabase/agency";
import { call, form, providerUrl } from "./http";
import { seal, unseal } from "./secrets";

// The keys that let a studio's pages be connected: a Meta app (App ID and secret) and a Google
// client (Client ID and secret). A studio manager enters them in the app (Analytics, Pages, Set
// up); they are stored encrypted, one row per studio. A studio without its own falls back on
// the server's (META_APP_ID, META_APP_SECRET, GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET), if any.

export type MetaApp = { id: string; secret: string; config: string | null };
export type GoogleApp = { id: string; secret: string };
// `own`: entered by the studio itself, so its sign-ins come back to its own address.
export type AppKeys = { meta: (MetaApp & { own: boolean }) | null; google: (GoogleApp & { own: boolean }) | null };

export async function appKeys(agencyId: string): Promise<AppKeys> {
  const { data } = await scopedClient(agencyId).from("analytics_apps").select("meta_app_id, meta_secret, meta_config_id, google_client_id, google_secret").maybeSingle();
  const metaSecret = unseal<string>(data?.meta_secret);
  const googleSecret = unseal<string>(data?.google_secret);
  const env = process.env;
  return {
    meta: data?.meta_app_id && metaSecret ? { id: data.meta_app_id, secret: metaSecret, config: data.meta_config_id, own: true } : env.META_APP_ID && env.META_APP_SECRET ? { id: env.META_APP_ID, secret: env.META_APP_SECRET, config: env.META_LOGIN_CONFIG_ID || null, own: false } : null,
    google: data?.google_client_id && googleSecret ? { id: data.google_client_id, secret: googleSecret, own: true } : env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET ? { id: env.GOOGLE_CLIENT_ID, secret: env.GOOGLE_CLIENT_SECRET, own: false } : null,
  };
}

export async function saveMetaApp(agencyId: string, app: MetaApp, by: string) {
  const { error } = await scopedClient(agencyId).from("analytics_apps").upsert({ meta_app_id: app.id, meta_secret: seal(app.secret), meta_config_id: app.config, updated_by: by }, { onConflict: "agency_id" });
  if (error) throw new Error(error.message);
}

export async function saveGoogleApp(agencyId: string, app: GoogleApp, by: string) {
  const { error } = await scopedClient(agencyId).from("analytics_apps").upsert({ google_client_id: app.id, google_secret: seal(app.secret), updated_by: by }, { onConflict: "agency_id" });
  if (error) throw new Error(error.message);
}

export async function removeApp(agencyId: string, provider: "meta" | "google", by: string) {
  const cleared = provider === "meta" ? { meta_app_id: null, meta_secret: null, meta_config_id: null } : { google_client_id: null, google_secret: null };
  await scopedClient(agencyId).from("analytics_apps").update({ ...cleared, updated_by: by }).eq("agency_id", agencyId);
}

// Does Meta know this App ID and secret together? Null when it does, else what to fix (in
// English and French).
export async function checkMetaApp(id: string, secret: string): Promise<L | null> {
  if (!/^\d{8,20}$/.test(id)) return l("The App ID is only digits (about 15 or 16 of them).", "L'App ID ne contient que des chiffres (15 ou 16 environ).");
  if (!/^[0-9a-f]{32}$/i.test(secret)) return l("The App secret is 32 letters and digits. Press Show in Meta, then copy all of it.", "L'App secret compte 32 lettres et chiffres. Appuyez sur Show (Afficher) chez Meta, puis copiez-le en entier.");
  try {
    const res = await call<{ access_token?: string }>(providerUrl("graph.facebook.com", `/oauth/access_token?${new URLSearchParams({ client_id: id, client_secret: secret, grant_type: "client_credentials" })}`), { timeout: 15_000 });
    return res.ok && res.body?.access_token ? null : l("Meta doesn't know this App ID and secret together. Copy both again from the same app.", "Meta ne reconnaît pas cet App ID avec ce secret. Recopiez les deux depuis la même app.");
  } catch {
    return l("Couldn't reach Meta to check. Try again in a minute.", "Impossible de joindre Meta pour vérifier. Réessayez dans une minute.");
  }
}

// The same for Google. It has no call that only checks a client, so a sign-in code that can't
// be right is sent: Google answers "invalid_client" for a wrong pair, and complains about the
// code for a right one.
export async function checkGoogleApp(id: string, secret: string): Promise<L | null> {
  if (!/^[\w-]+\.apps\.googleusercontent\.com$/.test(id)) return l("The Client ID ends with .apps.googleusercontent.com.", "Le Client ID se termine par .apps.googleusercontent.com.");
  if (secret.length < 12 || /\s/.test(secret)) return l("The Client secret looks cut short. Copy all of it.", "Le Client secret semble coupé. Copiez-le en entier.");
  try {
    const res = await call<{ error?: string }>(providerUrl("oauth2.googleapis.com", "/token"), { ...form({ code: "check", client_id: id, client_secret: secret, redirect_uri: "https://localhost", grant_type: "authorization_code" }), timeout: 15_000 });
    return res.body?.error === "invalid_client" || res.body?.error === "unauthorized_client" ? l("Google doesn't know this Client ID and secret together. Copy both again from the same client.", "Google ne reconnaît pas ce Client ID avec ce secret. Recopiez les deux depuis le même client.") : null;
  } catch {
    return l("Couldn't reach Google to check. Try again in a minute.", "Impossible de joindre Google pour vérifier. Réessayez dans une minute.");
  }
}

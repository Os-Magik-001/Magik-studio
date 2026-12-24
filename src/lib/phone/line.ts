import "server-only";
import { l, type L } from "@/lib/i18n";
import { call, providerUrl } from "@/lib/analytics/http";
import { seal, unseal } from "@/lib/analytics/secrets";
import { scopedClient } from "@/lib/supabase/agency";

// A studio's phone line: its own Twilio account, linked once by a studio manager (CRM, Phone).
// The manager pastes the two keys and picks a number; the app makes the rest at Twilio itself
// (a key that signs calls in, and the "app" that sends them to this server).

export type Line = {
  accountSid: string;
  authToken: string;
  trial: boolean;
  keySid: string | null;
  keySecret: string | null;
  appSid: string | null;
  number: string | null;
  numberSid: string | null;
  forwardTo: string | null;
  // The number's texts come to this server.
  textsReady: boolean;
  // A copy of each call is kept.
  recordCalls: boolean;
  // What was said is written down too, and summed up.
  transcribeCalls: boolean;
};
export type ReadyLine = Line & { keySid: string; keySecret: string; appSid: string; number: string };

export async function phoneLine(agencyId: string): Promise<Line | null> {
  const { data } = await scopedClient(agencyId).from("phone_lines").select("account_sid, auth_token, trial, key_sid, key_secret, app_sid, number, number_sid, forward_to, texts_ready, record_calls, transcribe_calls").maybeSingle();
  const authToken = unseal<string>(data?.auth_token);
  if (!data || !authToken) return null;
  return { accountSid: data.account_sid, authToken, trial: data.trial, keySid: data.key_sid, keySecret: unseal<string>(data.key_secret), appSid: data.app_sid, number: data.number, numberSid: data.number_sid, forwardTo: data.forward_to, textsReady: data.texts_ready, recordCalls: data.record_calls, transcribeCalls: data.record_calls && data.transcribe_calls };
}

export const isReady = (line: Line | null): line is ReadyLine => !!(line?.keySid && line.keySecret && line.appSid && line.number);

// Whether this studio's sellers can call from the app.
export const canCall = async (agencyId: string) => isReady(await phoneLine(agencyId));

// ---------------------------------------------------------------- Twilio's side

type Keys = { accountSid: string; authToken: string };

export async function twilio<T>(keys: Keys, path: string, options: { fields?: Record<string, string>; method?: string } = {}) {
  return call<(T & { code?: number; message?: string }) | null>(providerUrl("api.twilio.com", `/2010-04-01/Accounts/${keys.accountSid}${path}`), {
    method: options.method ?? (options.fields ? "POST" : "GET"),
    headers: { authorization: `Basic ${Buffer.from(`${keys.accountSid}:${keys.authToken}`).toString("base64")}`, ...(options.fields ? { "content-type": "application/x-www-form-urlencoded" } : {}) },
    body: options.fields ? new URLSearchParams(options.fields).toString() : undefined,
    timeout: 15_000,
  });
}

const UNREACHED = l("Couldn't reach Twilio. Try again in a minute.", "Impossible de joindre Twilio. Réessayez dans une minute.");
const refused = (where: string, res: { status: number; body: { code?: number; message?: string } | null }) => {
  console.error("[phone]", where, res.status, res.body?.code ?? "", (res.body?.message ?? "").slice(0, 200));
  return res.status === 401 ? l("Twilio no longer accepts these keys. Paste them again.", "Twilio n'accepte plus ces clés. Collez-les à nouveau.") : l("Twilio refused. Check that the account is active and has credit, then try again.", "Twilio a refusé. Vérifiez que le compte est actif et a du crédit, puis réessayez.");
};

// Does Twilio know this Account SID and Auth Token together? What to fix when it doesn't.
export async function checkAccount(keys: Keys): Promise<{ trial: boolean } | { problem: L }> {
  if (/^SK/i.test(keys.accountSid)) return { problem: l("That's an API key. The Account SID starts with AC.", "C'est une clé API. L'Account SID commence par AC.") };
  if (!/^AC[0-9a-f]{32}$/i.test(keys.accountSid)) return { problem: l("The Account SID starts with AC, then 32 letters and digits.", "L'Account SID commence par AC, suivi de 32 lettres et chiffres.") };
  if (!/^[0-9a-f]{32}$/i.test(keys.authToken)) return { problem: l("The Auth Token is 32 letters and digits. Press Show, then copy all of it.", "L'Auth Token compte 32 lettres et chiffres. Appuyez sur Show, puis copiez-le en entier.") };
  try {
    const res = await twilio<{ status?: string; type?: string }>(keys, ".json");
    if (res.status === 401 || res.status === 404) return { problem: l("Twilio doesn't know these two keys together. Copy both again.", "Twilio ne reconnaît pas ces deux clés ensemble. Recopiez les deux.") };
    if (!res.ok || !res.body) return { problem: refused("account", res) };
    if (res.body.status !== "active") return { problem: l("This Twilio account is suspended or closed. Open Twilio to fix it.", "Ce compte Twilio est suspendu ou fermé. Ouvrez Twilio pour régler ça.") };
    return { trial: res.body.type === "Trial" };
  } catch {
    return { problem: UNREACHED };
  }
}

export type OwnNumber = { sid: string; number: string };

// The numbers the account owns that can make calls.
export async function ownNumbers(keys: Keys): Promise<{ numbers: OwnNumber[] } | { problem: L }> {
  try {
    const res = await twilio<{ incoming_phone_numbers?: { sid: string; phone_number: string; capabilities?: { voice?: boolean } }[] }>(keys, "/IncomingPhoneNumbers.json?PageSize=100");
    if (!res.ok || !res.body) return { problem: refused("numbers", res) };
    return { numbers: (res.body.incoming_phone_numbers ?? []).filter((n) => n.capabilities?.voice !== false).map((n) => ({ sid: n.sid, number: n.phone_number })) };
  } catch {
    return { problem: UNREACHED };
  }
}

// Where Twilio asks this server what to do: whom to dial, how a call ended, who called back; and
// where it brings a text someone sent the number, how a text the studio sent went, and how one
// to a teammate's cell went.
export const stepUrl = (origin: string, agencyId: string, step: "dial" | "ended" | "incoming" | "text" | "texted" | "celled" | "notice" | "heard" | "recorded", more = "") => `${origin}/api/phone/${step}?line=${agencyId}${more}`;

// Makes the line work: the key and the app are created at Twilio (or the app is given this
// address again), the number's texts come here, and its own calls too when a phone is there to
// take them.
export async function openLine(agencyId: string, line: Line, pick: OwnNumber, forwardTo: string | null, origin: string, name: string, by: string): Promise<L | null> {
  const save = async (fields: Record<string, string | boolean | null>) => {
    const { error } = await scopedClient(agencyId).from("phone_lines").update({ ...fields, updated_by: by }).eq("agency_id", agencyId);
    if (error) throw new Error(error.message);
  };
  const label = `${name} CRM`.slice(0, 64);
  try {
    if (!line.keySid || !line.keySecret) {
      const key = await twilio<{ sid?: string; secret?: string }>(line, "/Keys.json", { fields: { FriendlyName: label } });
      if (!key.ok || !key.body?.sid || !key.body.secret) return refused("key", key);
      // Twilio shows the secret once: it is kept before anything else can fail.
      await save({ key_sid: key.body.sid, key_secret: seal(key.body.secret) });
    }
    const fields = { FriendlyName: label, VoiceUrl: stepUrl(origin, agencyId, "dial"), VoiceMethod: "POST" };
    let app = line.appSid ? await twilio<{ sid?: string }>(line, `/Applications/${line.appSid}.json`, { fields }) : null;
    // The first time, or someone deleted it at Twilio.
    if (!app || app.status === 404) app = await twilio<{ sid?: string }>(line, "/Applications.json", { fields });
    if (!app.ok || !app.body?.sid) return refused("app", app);
    await save({ app_sid: app.body.sid });

    // The number that took the call-backs and the texts until now takes them no more.
    if (line.numberSid && line.numberSid !== pick.sid) await releaseNumber(line, line.numberSid, { voice: !!line.forwardTo, texts: line.textsReady });
    else if (line.numberSid && line.forwardTo && !forwardTo) await releaseNumber(line, line.numberSid, { voice: true, texts: false });
    const calls: Record<string, string> = forwardTo ? { VoiceUrl: stepUrl(origin, agencyId, "incoming"), VoiceMethod: "POST", VoiceApplicationSid: "" } : {};
    const number = await twilio(line, `/IncomingPhoneNumbers/${pick.sid}.json`, { fields: { SmsUrl: stepUrl(origin, agencyId, "text"), SmsMethod: "POST", ...calls } });
    if (!number.ok) return refused("number", number);
    await save({ number: pick.number, number_sid: pick.sid, forward_to: forwardTo, texts_ready: true });
    return null;
  } catch (e) {
    console.error("[phone] open", e);
    return UNREACHED;
  }
}

const releaseNumber = (line: Line, sid: string, what: { voice: boolean; texts: boolean }) =>
  what.voice || what.texts ? twilio(line, `/IncomingPhoneNumbers/${sid}.json`, { fields: { ...(what.voice ? { VoiceUrl: "" } : {}), ...(what.texts ? { SmsUrl: "" } : {}) } }) : null;

// The first text from a line set up before texts existed: the number's replies are sent here from
// now on. Leaves the line as it was when Twilio refuses (the text still goes; replies don't come).
export async function hookTexts(agencyId: string, line: Line, origin: string) {
  if (line.textsReady || !line.numberSid) return;
  try {
    const res = await twilio(line, `/IncomingPhoneNumbers/${line.numberSid}.json`, { fields: { SmsUrl: stepUrl(origin, agencyId, "text"), SmsMethod: "POST" } });
    if (!res.ok) return void refused("texts", res);
    await scopedClient(agencyId).from("phone_lines").update({ texts_ready: true }).eq("agency_id", agencyId);
    line.textsReady = true;
  } catch (e) {
    console.error("[phone] texts", e);
  }
}

// Takes the line out of the app, and what the app made out of the Twilio account. The account
// and its number stay the studio's.
export async function closeLine(agencyId: string, line: Line | null) {
  if (line) {
    await Promise.allSettled([
      line.numberSid ? releaseNumber(line, line.numberSid, { voice: !!line.forwardTo, texts: line.textsReady }) : null,
      line.appSid ? twilio(line, `/Applications/${line.appSid}.json`, { method: "DELETE" }) : null,
      line.keySid ? twilio(line, `/Keys/${line.keySid}.json`, { method: "DELETE" }) : null,
    ]);
  }
  await scopedClient(agencyId).from("phone_lines").delete().eq("agency_id", agencyId);
}

export async function saveAccount(agencyId: string, keys: Keys, trial: boolean, by: string) {
  const before = await phoneLine(agencyId);
  const row = { account_sid: keys.accountSid, auth_token: seal(keys.authToken), trial, updated_by: by };
  // Another account: what was made in the old one is of no use.
  const fresh = before && before.accountSid !== keys.accountSid ? { key_sid: null, key_secret: null, app_sid: null, number: null, number_sid: null, forward_to: null, texts_ready: false } : {};
  const { error } = await scopedClient(agencyId).from("phone_lines").upsert({ ...row, ...fresh }, { onConflict: "agency_id" });
  if (error) throw new Error(error.message);
}

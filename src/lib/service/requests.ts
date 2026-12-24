import "server-only";
import type { Db } from "@/lib/supabase/admin";
import { categoryOf, readPreferences } from "@/lib/preferences";
import { scopedClient } from "@/lib/supabase/agency";
import { e164, readable } from "@/lib/phone/number";
import { contactFor } from "@/lib/phone/texts";
import { endedAs } from "@/lib/phone/wire";

// The calls to give back, and who hears about them. Every function takes the studio's own client
// and expects the caller to have checked who asks.

type Fields = { source?: "client" | "team"; topic?: string | null; note?: string | null; phone?: string | null; call_at?: string | null; asked_by?: string | null };

// A client has one open call to make: a new wish changes it. `fresh`: there was none.
export async function openRequest(db: Db, clientId: string, fields: Fields): Promise<{ id: string; fresh: boolean } | null> {
  const change = async () => {
    const { data } = await db.from("support_requests").update(fields).eq("client_id", clientId).eq("status", "open").select("id").maybeSingle();
    return data && { id: data.id, fresh: false };
  };
  const changed = await change();
  if (changed) return changed;
  const { data, error } = await db.from("support_requests").insert({ client_id: clientId, ...fields }).select("id").maybeSingle();
  if (data) return { id: data.id, fresh: true };
  // Two at once: the other one is there now.
  if (error?.code === "23505") return change();
  console.error("[service] open", error?.message);
  return null;
}

// Nothing left to call about. `mark`: written down even when no call was open, so that the
// reasons the app had to suggest one are settled.
export async function closeRequest(db: Db, clientId: string, by: string, mark = false): Promise<boolean> {
  const done = { status: "done", closed_at: new Date().toISOString(), closed_by: by };
  const { data, error } = await db.from("support_requests").update(done).eq("client_id", clientId).eq("status", "open").select("id");
  if (error) return false;
  if (data.length || !mark) return true;
  const { error: failed } = await db.from("support_requests").insert({ client_id: clientId, source: "team", ...done });
  return !failed;
}

// ---------------------------------------------------------------- notices

type Words = (fr: boolean) => { title: string; body: string };

async function tell(db: Db, people: { id: string; preferences: unknown; paused_at: string | null }[] | null, row: { kind: string; client_id: string; video_id?: string }, words: Words) {
  const ready = (people ?? []).filter((p) => !p.paused_at && !(readPreferences(p.preferences).muted ?? []).includes(categoryOf(row.kind)));
  if (!ready.length) return;
  const { error } = await db.from("notifications").insert(
    ready.map((p) => {
      const { title, body } = words((readPreferences(p.preferences).lang ?? "fr") === "fr");
      return { video_id: null, ...row, user_id: p.id, title: title.slice(0, 200), body: body.slice(0, 300) };
    }),
  );
  if (error) console.error("[service] notice", error.message);
}

// The studio's managers, its client service and its sellers, each in their own language.
export async function tellTeam(db: Db, clientId: string, kind: "support_ask" | "support_missed", words: Words) {
  const { data } = await db.from("profiles").select("id, preferences, paused_at").in("role", ["admin", "seller", "support"]);
  await tell(db, data, { kind, client_id: clientId }, words);
}
export async function tellClient(db: Db, clientId: string, kind: "support_tried" | "support_planned", words: Words) {
  const { data } = await db.from("profiles").select("id, preferences, paused_at").eq("role", "client").eq("client_id", clientId);
  await tell(db, data, { kind, client_id: clientId }, words);
}

// The people who make a video, its editor and the managers, hear what its client said on the
// phone.
export async function tellMakers(db: Db, video: { id: string; title: string; client_id: string }, by: string, said: string) {
  const { data: film } = await db.from("videos").select("editor_id").eq("id", video.id).maybeSingle();
  const { data } = await db.from("profiles").select("id, role, preferences, paused_at").in("role", ["admin", "editor"]);
  const makers = (data ?? []).filter((p) => p.id !== by && (p.role === "admin" || p.id === film?.editor_id));
  await tell(db, makers, { kind: "client_word", client_id: video.client_id, video_id: video.id }, (fr) => ({ title: fr ? `Le client a dit : ${video.title}` : `The client said: ${video.title}`, body: said }));
}

// ---------------------------------------------------------------- someone calls the studio

// The client whose number this is, whichever way it was typed.
async function clientAt(db: Db, number: string) {
  const { data } = await db.from("clients").select("id, phone").not("phone", "is", null).order("created_at", { ascending: false }).limit(1000);
  return (data ?? []).find((c) => e164(c.phone) === number)?.id ?? null;
}

// Someone rings the studio's number: when it is a client, or a contact of the CRM, the call is
// written down. Its id, to hear how it ended. Never stands in the way of the call itself.
export async function someoneRings(agencyId: string, fields: URLSearchParams, written: boolean): Promise<string | null> {
  try {
    const from = e164(fields.get("From"));
    if (!from) return null;
    const db = scopedClient(agencyId);
    const clientId = await clientAt(db, from);
    const leadId = clientId ? null : await contactFor(agencyId, from);
    if (!clientId && !leadId) return null;
    const { data } = await db
      .from("phone_calls")
      .insert({ client_id: clientId, lead_id: leadId, direction: "in", number: from, status: "ringing", provider_sid: fields.get("CallSid"), ...(written ? { summary_state: "waiting" } : {}) })
      .select("id")
      .maybeSingle();
    return data?.id ?? null;
  } catch (e) {
    console.error("[service] incoming", e);
    return null;
  }
}

// That call is over. Nobody picked up: the team hears of it, to call back.
export async function clientRang(agencyId: string, call: { client_id: string | null; direction: string; number: string }, dialStatus: string | null) {
  if (call.direction !== "in" || !call.client_id || endedAs(dialStatus) === "completed") return;
  const db = scopedClient(agencyId);
  const { data: client } = await db.from("clients").select("name").eq("id", call.client_id).maybeSingle();
  if (!client) return;
  await tellTeam(db, call.client_id, "support_missed", (fr) => ({ title: fr ? `Appel manqué : ${client.name}` : `Missed call: ${client.name}`, body: readable(call.number) }));
}

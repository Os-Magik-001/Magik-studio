import "server-only";
import { providerUrl } from "@/lib/analytics/http";
import { createPlatformClient, type Db } from "@/lib/supabase/admin";
import { scopedClient } from "@/lib/supabase/agency";
import { phoneLine, type Line } from "./line";

// A copy of every recorded call, in the studio's own files (the private "calls" bucket). The
// phone company makes the recording; it is copied here as soon as it is ready, so it stays with
// the contact or the client whatever happens to the account there. One that couldn't be copied is
// tried again every 15 minutes (/api/crm/leads), for half a day.

export const CALLS = "calls";
const TRIES = 50;

export const recordingUrl = (line: Line, sid: string) => providerUrl("api.twilio.com", `/2010-04-01/Accounts/${line.accountSid}/Recordings/${sid}.mp3`);
export const lineKeys = (line: Line) => `Basic ${Buffer.from(`${line.accountSid}:${line.authToken}`).toString("base64")}`;

type Copied = "kept" | "later" | "gone";

async function copy(db: Db, agencyId: string, line: Line, call: { id: string; recording_sid: string }): Promise<Copied> {
  try {
    const res = await fetch(recordingUrl(line, call.recording_sid), { headers: { authorization: lineKeys(line) }, cache: "no-store", signal: AbortSignal.timeout(90_000) });
    // Not there: it may still be on its way, or it was deleted at the phone company.
    if (!res.ok) return "later";
    const path = `${agencyId}/${call.id}.mp3`;
    const { error } = await db.storage.from(CALLS).upload(path, await res.arrayBuffer(), { contentType: "audio/mpeg", upsert: true });
    if (error) throw error;
    const { data, error: unsaved } = await db.from("phone_calls").update({ recording_path: path }).eq("id", call.id).select("id");
    if (unsaved) throw unsaved;
    // The contact was deleted meanwhile: their recording goes with them.
    if (!data.length) await db.storage.from(CALLS).remove([path]);
    return data.length ? "kept" : "gone";
  } catch (e) {
    console.error("[calls] copy", e instanceof Error ? e.message : e);
    return "later";
  }
}

// The call that has just ended: its recording can take a few seconds to be there.
export async function keepCopy(agencyId: string, line: Line, call: { id: string; recording_sid: string }) {
  const db = scopedClient(agencyId);
  for (const wait of [0, 4000, 12_000]) {
    if (wait) await new Promise((r) => setTimeout(r, wait));
    if ((await copy(db, agencyId, line, call)) !== "later") return;
  }
  await db.from("phone_calls").update({ recording_tries: 1 }).eq("id", call.id).is("recording_path", null);
}

// The copies still missing, every studio's. How many were made.
export async function keepMissingCopies(): Promise<number> {
  const { data } = await createPlatformClient()
    .from("phone_calls")
    .select("id, agency_id, recording_sid, recording_tries")
    .not("recording_sid", "is", null)
    .is("recording_path", null)
    .lt("recording_tries", TRIES)
    // The ones just recorded are being copied as they end.
    .lt("created_at", new Date(Date.now() - 5 * 60_000).toISOString())
    .order("recording_tries")
    .limit(40);
  const lines = new Map<string, Line | null>();
  let kept = 0;
  for (const call of data ?? []) {
    if (!lines.has(call.agency_id)) lines.set(call.agency_id, await phoneLine(call.agency_id));
    const line = lines.get(call.agency_id);
    const db = scopedClient(call.agency_id);
    const how = line ? await copy(db, call.agency_id, line, { id: call.id, recording_sid: call.recording_sid! }) : "later";
    if (how === "kept") kept++;
    if (how === "later") await db.from("phone_calls").update({ recording_tries: call.recording_tries + 1 }).eq("id", call.id);
  }
  return kept;
}

// The recordings of a contact or a client, read before they are deleted, to remove after.
export async function recordingsOf(db: Db, who: { lead: string } | { client: string }): Promise<string[]> {
  const calls = db.from("phone_calls").select("recording_path").not("recording_path", "is", null);
  const { data } = await ("lead" in who ? calls.eq("lead_id", who.lead) : calls.eq("client_id", who.client)).limit(2000);
  return (data ?? []).map((c) => c.recording_path!);
}

export async function removeRecordings(db: Db, paths: string[]) {
  for (let i = 0; i < paths.length; i += 200) {
    const { error } = await db.storage.from(CALLS).remove(paths.slice(i, i + 200));
    if (error) console.error("[calls] recordings left", error.message);
  }
}

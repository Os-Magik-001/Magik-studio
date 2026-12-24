import type { NextRequest } from "next/server";
import { fullName } from "@/lib/crm/types";
import { caller, mayHear } from "@/lib/phone/caller";
import { CALLS, lineKeys, recordingUrl } from "@/lib/phone/copies";
import { phoneLine } from "@/lib/phone/line";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const KEPT = ["content-type", "content-length", "content-range", "accept-ranges"];

// A recorded call, played in the contact's or the client's file, or downloaded (?download=1), by
// whoever may hear it. The studio's own copy is served by a link that lasts an hour. The one just
// recorded, not copied yet, is passed through from the phone company, a piece at a time when the
// player asks for one (Safari always does).
export async function GET(request: NextRequest, { params }: { params: Promise<{ callId: string }> }) {
  const [{ viewer, db }, { callId }] = await Promise.all([caller(), params]);
  const none = () => new Response(null, { status: 404 });
  if (!UUID.test(callId)) return none();
  const { data: call } = await db.from("phone_calls").select("seller_id, client_id, recording_sid, recording_path, created_at, clients(name), leads(first_name, last_name)").eq("id", callId).maybeSingle();
  if (!call || !mayHear(viewer, call)) return none();
  const who = call.clients?.name ?? (call.leads ? fullName(call.leads) : "");
  const name = `${["Appel", who.replace(/[^\p{L}\p{N} .&'-]/gu, "").trim(), call.created_at.slice(0, 10)].filter(Boolean).join(" - ")}.mp3`;
  const download = request.nextUrl.searchParams.get("download") === "1";

  if (call.recording_path) {
    const { data } = await db.storage.from(CALLS).createSignedUrl(call.recording_path, 3600, download ? { download: name } : undefined);
    if (data) return new Response(null, { status: 302, headers: { location: data.signedUrl, "cache-control": "private, max-age=1800" } });
  }
  const line = call.recording_sid ? await phoneLine(viewer.agencyId) : null;
  if (!line) return none();
  const range = request.headers.get("range");
  let res: Response;
  try {
    res = await fetch(recordingUrl(line, call.recording_sid!), {
      headers: { authorization: lineKeys(line), ...(range ? { range } : {}) },
      cache: "no-store",
      signal: AbortSignal.timeout(30_000),
    });
  } catch {
    return new Response(null, { status: 504 });
  }
  if (!res.ok || !res.body) return new Response(null, { status: res.status === 404 ? 404 : 502 });
  const headers = new Headers({ "cache-control": "private, max-age=3600" });
  for (const header of KEPT) {
    const value = res.headers.get(header);
    if (value) headers.set(header, value);
  }
  if (!headers.has("content-type")) headers.set("content-type", "audio/mpeg");
  if (download) headers.set("content-disposition", `attachment; filename*=UTF-8''${encodeURIComponent(name)}`);
  return new Response(res.body, { status: res.status, headers });
}

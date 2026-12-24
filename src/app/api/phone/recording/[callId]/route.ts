import type { NextRequest } from "next/server";
import { caller } from "@/lib/phone/caller";
import { providerUrl } from "@/lib/analytics/http";
import { phoneLine } from "@/lib/phone/line";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const KEPT = ["content-type", "content-length", "content-range", "accept-ranges"];

// A recorded call, played in the contact's or the client's file. The recording stays in the studio's own phone
// account: it is passed through here, to a studio manager or the person who made the call, a
// piece at a time when the player asks for one (Safari always does).
export async function GET(request: NextRequest, { params }: { params: Promise<{ callId: string }> }) {
  const [{ viewer, db }, { callId }] = await Promise.all([caller(), params]);
  if (!UUID.test(callId)) return new Response(null, { status: 404 });
  const { data: call } = await db.from("phone_calls").select("seller_id, recording_sid").eq("id", callId).maybeSingle();
  if (!call?.recording_sid || (viewer.role !== "admin" && call.seller_id !== viewer.id)) return new Response(null, { status: 404 });
  const line = await phoneLine(viewer.agencyId);
  if (!line) return new Response(null, { status: 404 });
  const range = request.headers.get("range");
  let res: Response;
  try {
    res = await fetch(providerUrl("api.twilio.com", `/2010-04-01/Accounts/${line.accountSid}/Recordings/${call.recording_sid}.mp3`), {
      headers: { authorization: `Basic ${Buffer.from(`${line.accountSid}:${line.authToken}`).toString("base64")}`, ...(range ? { range } : {}) },
      cache: "no-store",
      signal: AbortSignal.timeout(30_000),
    });
  } catch {
    return new Response(null, { status: 504 });
  }
  if (!res.ok || !res.body) return new Response(null, { status: res.status === 404 ? 404 : 502 });
  const headers = new Headers({ "cache-control": "private, max-age=3600" });
  for (const name of KEPT) {
    const value = res.headers.get(name);
    if (value) headers.set(name, value);
  }
  if (!headers.has("content-type")) headers.set("content-type", "audio/mpeg");
  return new Response(res.body, { status: res.status, headers });
}

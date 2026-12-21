import type { NextRequest } from "next/server";
import { siteOrigin } from "@/lib/invites";
import { isReady, phoneLine, stepUrl } from "@/lib/phone/line";
import { cellOf, cellWent, fromCell, relayToCells } from "@/lib/phone/cells";
import { textCame, textWent } from "@/lib/phone/texts";
import { endedAs, hangUp, isSigned, quiet, ring } from "@/lib/phone/wire";
import { scopedClient } from "@/lib/supabase/agency";

// Twilio asks here what to do with a call. Every request is signed with the studio's own
// account token; anything else is turned away.
//   dial      a seller pressed Call: whom to ring
//   ended     that call is over: how, and how long they talked
//   incoming  someone called the studio's number: ring the studio's phone
//   text      someone texted the studio's number: into the CRM, and on to the team's cells;
//             or a teammate answered from their cell: on to the contact
//   texted    how a text the studio sent went
//   celled    how a text to a teammate's cell went

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const answer = (text: string) => new Response(text, { headers: { "content-type": "text/xml; charset=utf-8", "cache-control": "no-store" } });

export async function POST(request: NextRequest, { params }: { params: Promise<{ step: string }> }) {
  const { step } = await params;
  const query = request.nextUrl.searchParams;
  const agencyId = query.get("line") ?? "";
  const fields = new URLSearchParams(await request.text());
  const origin = await siteOrigin();
  const line = UUID.test(agencyId) ? await phoneLine(agencyId) : null;
  if (!line || !isSigned(line.authToken, request.headers.get("x-twilio-signature"), `${origin}${request.nextUrl.pathname}${request.nextUrl.search}`, fields)) return new Response(null, { status: 403 });
  const db = scopedClient(agencyId);

  if (step === "dial") {
    const id = fields.get("call") ?? "";
    if (!isReady(line) || !UUID.test(id)) return answer(hangUp());
    // Only a call the app just wrote down, and only once.
    const { data: placed } = await db
      .from("phone_calls")
      .update({ status: "ringing", provider_sid: fields.get("CallSid") })
      .eq("id", id)
      .eq("status", "starting")
      .gte("created_at", new Date(Date.now() - 2 * 60_000).toISOString())
      .select("number")
      .maybeSingle();
    if (!placed) return answer(hangUp());
    return answer(ring(placed.number, { from: line.number, seconds: 35, then: stepUrl(origin, agencyId, "ended", `&call=${id}`) }));
  }

  if (step === "ended") {
    const id = query.get("call") ?? "";
    const seconds = Math.max(0, Math.round(Number(fields.get("DialCallDuration")) || 0));
    if (UUID.test(id)) {
      const { error } = await db.from("phone_calls").update({ status: endedAs(fields.get("DialCallStatus")), seconds, ended_at: new Date().toISOString() }).eq("id", id).eq("status", "ringing");
      if (error) console.error("[phone] ended", error.message);
    }
    return answer(hangUp());
  }

  if (step === "incoming") return answer(line.forwardTo ? ring(line.forwardTo, { seconds: 30 }) : hangUp());

  // No answer goes back in the reply itself: a seller writes back from the CRM or their cell.
  if (step === "text") {
    const cell = await cellOf(agencyId, fields);
    if (cell) await fromCell(agencyId, line, cell, fields, origin);
    else {
      const came = await textCame(agencyId, fields);
      if (came) await relayToCells(agencyId, line, came, origin).catch((e) => console.error("[cells] relay", e));
    }
    return answer(quiet());
  }

  if (step === "texted") {
    const id = query.get("text") ?? "";
    if (UUID.test(id)) await textWent(agencyId, id, fields);
    return new Response(null, { status: 204 });
  }

  if (step === "celled") {
    const id = query.get("cell") ?? "";
    if (UUID.test(id)) await cellWent(agencyId, id, fields);
    return new Response(null, { status: 204 });
  }
  return new Response(null, { status: 404 });
}

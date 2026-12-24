import { after, type NextRequest } from "next/server";
import { siteOrigin } from "@/lib/invites";
import { isReady, phoneLine, stepUrl, type Line } from "@/lib/phone/line";
import { cellOf, cellWent, fromCell, relayToCells } from "@/lib/phone/cells";
import { keepCopy } from "@/lib/phone/copies";
import { textCame, textWent } from "@/lib/phone/texts";
import { endedAs, hangUp, isSigned, quiet, recordedNotice, ring } from "@/lib/phone/wire";
import { heardLine } from "@/lib/crm/call-lines";
import { summarizeCall } from "@/lib/crm/call-summary";
import { clientRang, someoneRings } from "@/lib/service/requests";
import { scopedClient } from "@/lib/supabase/agency";

// Twilio asks here what to do with a call. Every request is signed with the studio's own
// account token; anything else is turned away.
//   dial      a seller pressed Call: whom to ring
//   ended     that call is over: how, and how long they talked
//   incoming  someone called the studio's number: ring the studio's phone, and when it is a
//             client or a contact, write the call down
//   text      someone texted the studio's number: into the CRM, and on to the team's cells;
//             or a teammate answered from their cell: on to the contact
//   texted    how a text the studio sent went
//   celled    how a text to a teammate's cell went
//   notice    a recorded call: what the contact hears before being joined
//   heard     a recorded call: a line one side said, and when the call stops being heard
//   recorded  a recorded call: the recording is ready, a copy is made

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Where the recording is announced, what tells the contact about it, and where the words go.
const recording = (line: Line, origin: string, agencyId: string, id: string, incoming = false) =>
  line.recordCalls
    ? {
        recorded: stepUrl(origin, agencyId, "recorded", `&call=${id}`),
        ...(incoming ? {} : { notice: stepUrl(origin, agencyId, "notice") }),
        ...(line.transcribeCalls ? { heard: stepUrl(origin, agencyId, "heard", `&call=${id}${incoming ? "&way=in" : ""}`) } : {}),
      }
    : undefined;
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
      .update({ status: "ringing", provider_sid: fields.get("CallSid"), ...(line.transcribeCalls ? { summary_state: "waiting" as const } : {}) })
      .eq("id", id)
      .eq("status", "starting")
      .gte("created_at", new Date(Date.now() - 2 * 60_000).toISOString())
      .select("number")
      .maybeSingle();
    if (!placed) return answer(hangUp());
    return answer(ring(placed.number, { from: line.number, seconds: 35, then: stepUrl(origin, agencyId, "ended", `&call=${id}`), record: recording(line, origin, agencyId, id) }));
  }

  if (step === "ended") {
    const id = query.get("call") ?? "";
    const seconds = Math.max(0, Math.round(Number(fields.get("DialCallDuration")) || 0));
    if (UUID.test(id)) {
      const { data: over, error } = await db.from("phone_calls").update({ status: endedAs(fields.get("DialCallStatus")), seconds, ended_at: new Date().toISOString() }).eq("id", id).eq("status", "ringing").select("client_id, direction, number").maybeSingle();
      if (error) console.error("[phone] ended", error.message);
      else if (over) await clientRang(agencyId, over, fields.get("DialCallStatus")).catch((e) => console.error("[service] missed", e));
    }
    return answer(hangUp());
  }

  if (step === "incoming") {
    if (!line.forwardTo) return answer(hangUp());
    const id = await someoneRings(agencyId, fields, line.transcribeCalls);
    return answer(ring(line.forwardTo, { seconds: 30, incoming: true, ...(id ? { then: stepUrl(origin, agencyId, "ended", `&call=${id}`), record: recording(line, origin, agencyId, id, true) } : {}) }));
  }

  if (step === "notice") return answer(recordedNotice());

  if (step === "heard") {
    const id = query.get("call") ?? "";
    if (!UUID.test(id)) return new Response(null, { status: 204 });
    const event = fields.get("TranscriptionEvent");
    const said = heardLine(fields, new Date(), query.get("way") === "in");
    if (said) {
      const { error } = await db.from("call_lines").upsert({ phone_call_id: id, track: said.track, seq: said.seq, said: said.said, said_at: said.at }, { onConflict: "phone_call_id,track,seq", ignoreDuplicates: true });
      if (error) console.error("[calls] line", error.message);
    } else if (event === "transcription-stopped") {
      // The last lines may still be on their way: sum up a moment later.
      after(async () => {
        await new Promise((r) => setTimeout(r, 5000));
        await summarizeCall(agencyId, id);
      });
    } else if (event === "transcription-error") console.error("[calls] transcription", fields.get("TranscriptionErrorCode"), (fields.get("TranscriptionError") ?? "").slice(0, 200));
    return new Response(null, { status: 204 });
  }

  if (step === "recorded") {
    const id = query.get("call") ?? "";
    const sid = fields.get("RecordingSid") ?? "";
    if (UUID.test(id) && fields.get("RecordingStatus") === "completed" && /^RE[0-9a-f]{32}$/.test(sid)) {
      const seconds = Math.max(0, Math.round(Number(fields.get("RecordingDuration")) || 0));
      const { error } = await db.from("phone_calls").update({ recording_sid: sid, recording_seconds: seconds }).eq("id", id);
      if (error) console.error("[calls] recorded", error.message);
      else after(() => keepCopy(agencyId, line, { id, recording_sid: sid }));
    }
    return new Response(null, { status: 204 });
  }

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

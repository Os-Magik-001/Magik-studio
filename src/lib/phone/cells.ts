import "server-only";
import type { Db } from "@/lib/supabase/admin";
import { readPreferences } from "@/lib/preferences";
import { scopedClient } from "@/lib/supabase/agency";
import { cellCode, cellNotice, cellPick, cellRelay, cellWord, textProblem, tidyText, type CellNotice } from "@/lib/crm/texts";
import { stepUrl, twilio, type Line } from "./line";
import { e164 } from "./number";
import { contactFor, sendText, type Came } from "./texts";

// The team's own cells. A seller or a manager who turns it on (CRM › Texts) gets the contacts'
// texts there, sent from the studio's number, and answers by simply replying: the studio's
// number gets the answer from that cell, sends it on to the contact (who sees the studio's
// number), and keeps it in the conversation like a text written in the CRM.
//
// An answer goes to the contact whose text came to that cell last. "#1234 Bonjour" goes to the
// contact whose number ends in 1234 instead, and answers go there from then on.

const SID = /^[A-Za-z0-9]{10,64}$/;

type Sending = Line & { number: string };
type Teammate = { userId: string; number: string; active: boolean; leadId: string | null; wroteLeadId: string | null; fr: boolean; ready: boolean };

export type MyCell = { number: string; active: boolean; problem: string | null };

export async function readCell(db: Db, userId: string): Promise<MyCell | null> {
  const { data } = await db.from("text_cells").select("number, active, problem").eq("user_id", userId).maybeSingle();
  return data;
}

const frOf = (preferences: unknown) => (readPreferences(preferences).lang ?? "fr") === "fr";
const allowed = (p: { role: string; paused_at: string | null } | null) => !!p && (p.role === "admin" || p.role === "seller") && !p.paused_at;

// A text from the studio's number to a teammate's cell. Twilio says later whether it reached the
// phone (/api/phone/celled). Null when Twilio took it; else why not (a code textProblem() reads).
export async function textCell(agencyId: string, line: Sending, cell: { userId: string; number: string }, body: string, origin: string): Promise<string | null> {
  let problem: string | null = null;
  try {
    const res = await twilio<{ sid?: string }>(line, "/Messages.json", {
      fields: { To: cell.number, From: line.number, Body: body.slice(0, 1600), StatusCallback: stepUrl(origin, agencyId, "celled", `&cell=${cell.userId}`) },
    });
    if (!res.ok || !res.body?.sid) {
      problem = res.status === 401 ? "20003" : String(res.body?.code ?? "") || "unknown";
      console.error("[cells] send", res.status, res.body?.code ?? "", (res.body?.message ?? "").slice(0, 200));
    }
  } catch (e) {
    console.error("[cells] send", e);
    problem = "unreached";
  }
  await scopedClient(agencyId)
    .from("text_cells")
    .update(problem ? { problem, problem_at: new Date().toISOString() } : { problem: null, problem_at: null })
    .eq("user_id", cell.userId);
  return problem;
}

// How a text to a cell went, as Twilio tells it.
export async function cellWent(agencyId: string, userId: string, fields: URLSearchParams) {
  const status = fields.get("MessageStatus") ?? fields.get("SmsStatus");
  const db = scopedClient(agencyId).from("text_cells");
  if (status === "delivered") await db.update({ problem: null, problem_at: null }).eq("user_id", userId);
  else if (status === "undelivered" || status === "failed") await db.update({ problem: (fields.get("ErrorCode") || "unknown").slice(0, 40), problem_at: new Date().toISOString() }).eq("user_id", userId);
}

// A contact's text goes to the cells: their seller's if that seller turned it on, else every
// teammate's who did.
export async function relayToCells(agencyId: string, line: Line, text: Came, origin: string) {
  if (!line.number) return;
  const sending = { ...line, number: line.number };
  const db = scopedClient(agencyId);
  const { data } = await db.from("text_cells").select("user_id, number, lead_id, profiles(role, paused_at, preferences)").eq("active", true);
  const ready = (data ?? []).filter((c) => allowed(c.profiles) && c.number !== line.number && c.number !== text.number);
  const to = text.ownerId && ready.some((c) => c.user_id === text.ownerId) ? ready.filter((c) => c.user_id === text.ownerId) : ready;
  await Promise.allSettled(
    to.map(async (c) => {
      const switched = !text.stop && c.lead_id !== text.leadId;
      const problem = await textCell(agencyId, sending, { userId: c.user_id, number: c.number }, cellRelay(frOf(c.profiles?.preferences), { ...text, switched }), origin);
      // Only a text the cell got makes it the one its answers go to.
      if (!problem && switched) await db.from("text_cells").update({ lead_id: text.leadId }).eq("user_id", c.user_id);
    }),
  );
}

// The teammate whose cell this is, if it is one.
export async function cellOf(agencyId: string, fields: URLSearchParams): Promise<Teammate | null> {
  const from = e164(fields.get("From"));
  if (!from) return null;
  const { data } = await scopedClient(agencyId).from("text_cells").select("user_id, number, active, lead_id, wrote_lead_id, profiles(role, paused_at, preferences)").eq("number", from).maybeSingle();
  if (!data) return null;
  return { userId: data.user_id, number: data.number, active: data.active, leadId: data.lead_id, wroteLeadId: data.wrote_lead_id, fr: frOf(data.profiles?.preferences), ready: allowed(data.profiles) };
}

// The number a contact texts from: the one of their last text, else the one on their card.
async function numberOf(db: Db, lead: { id: string; phone: string | null }) {
  const { data } = await db.from("lead_messages").select("number").eq("lead_id", lead.id).order("created_at", { ascending: false }).limit(1).maybeSingle();
  return data?.number ?? e164(lead.phone);
}

// "#1234": the contact whose number ends so, the ones texting lately first. "#5145551234": the
// contact with that number.
async function leadByDigits(agencyId: string, digits: string): Promise<string | "none" | "many"> {
  const db = scopedClient(agencyId);
  if (digits.length > 4) {
    const number = e164(digits);
    return (number && (await contactFor(agencyId, number))) || "none";
  }
  const since = new Date(Date.now() - 60 * 86_400_000).toISOString();
  const { data: lately } = await db.from("lead_messages").select("lead_id").like("number", `%${digits}`).gte("created_at", since).order("created_at", { ascending: false }).limit(200);
  const recent = [...new Set((lately ?? []).map((r) => r.lead_id))];
  if (recent.length) return recent.length === 1 ? recent[0] : "many";
  const { data } = await db.from("leads").select("id, phone").like("phone", `%${[...digits].join("%")}%`).order("created_at", { ascending: false }).limit(2000);
  const ids = [...new Set((data ?? []).filter((l) => e164(l.phone)?.endsWith(digits)).map((l) => l.id))];
  return ids.length === 1 ? ids[0] : ids.length ? "many" : "none";
}

const nameOf = (lead: { first_name: string; last_name: string | null }) => [lead.first_name, lead.last_name].filter(Boolean).join(" ");

// A teammate texted the studio's number from their cell: an answer for a contact (or a pick, or a
// word for the phone company).
export async function fromCell(agencyId: string, line: Line, cell: Teammate, fields: URLSearchParams, origin: string) {
  const sid = fields.get("MessageSid") ?? fields.get("SmsSid") ?? "";
  if (!line.number || !cell.ready || !SID.test(sid)) return;
  const sending = { ...line, number: line.number };
  const db = scopedClient(agencyId);
  // Once: Twilio may bring the same text twice.
  const { data: first } = await db.from("text_cells").update({ last_sid: sid }).eq("user_id", cell.userId).or(`last_sid.is.null,last_sid.neq.${sid}`).select("user_id").maybeSingle();
  if (!first) return;
  const say = async (n: CellNotice) => void (await textCell(agencyId, sending, cell, cellNotice(cell.fr, n), origin));

  let body = tidyText(fields.get("Body") ?? "").slice(0, 1600);
  const media = Math.min(Math.max(0, Math.round(Number(fields.get("NumMedia")) || 0)), 10);
  // STOP: Twilio texts this cell no more, so the app stops trying; START brings it back.
  const word = cellWord(body);
  if (word) return void (await db.from("text_cells").update({ active: word === "resume" }).eq("user_id", cell.userId));

  let leadId = cell.leadId;
  const pick = cellPick(body);
  if (pick) {
    const found = await leadByDigits(agencyId, pick.digits);
    if (found === "none" || found === "many") return say({ kind: found, digits: pick.digits });
    leadId = found;
    body = pick.rest;
  }
  const { data: lead } = leadId ? await db.from("leads").select("id, first_name, last_name, phone, texts_stopped_at").eq("id", leadId).maybeSingle() : { data: null };
  if (!lead) return say({ kind: "nobody" });
  const name = nameOf(lead);
  if (!body) {
    if (pick) {
      await db.from("text_cells").update({ lead_id: lead.id }).eq("user_id", cell.userId);
      return say({ kind: "picked", name });
    }
    return media ? say({ kind: "photo" }) : undefined;
  }
  if (lead.texts_stopped_at) return say({ kind: "stopped", name });
  // Two automatic answers (driving mode, away) bouncing between a cell and a contact stop here.
  const { count } = await db.from("lead_messages").select("id", { count: "exact", head: true }).eq("seller_id", cell.userId).eq("from_cell", true).gte("created_at", new Date(Date.now() - 60_000).toISOString());
  if ((count ?? 0) >= 10) return void console.error("[cells] too many texts from one cell in a minute");

  const to = await numberOf(db, lead);
  const problem = (code: string | null | undefined) => textProblem(code)[cell.fr ? "fr" : "en"];
  if (!to || to === line.number) return say({ kind: "failed", name, problem: problem("21211") });
  const sent = await sendText(agencyId, sending, { leadId: lead.id, to, body, sellerId: cell.userId, fromCell: true }, origin);
  if (!sent || sent.problem !== null) return say({ kind: "failed", name, problem: problem(sent?.problem) });

  // Answered from the cell: their replies are read.
  await db.from("lead_messages").update({ read_at: new Date().toISOString() }).eq("lead_id", lead.id).eq("direction", "in").is("read_at", null);
  await db.from("text_cells").update({ lead_id: lead.id, wrote_lead_id: lead.id }).eq("user_id", cell.userId);

  // Said back only when it may surprise: a contact picked by number, a picture left out, or
  // someone else's text that came in while the answer was being written.
  const before = cell.wroteLeadId;
  let other: { first: string; code: string } | null = null;
  if (!pick && before && before !== lead.id) {
    const { data: last } = await db.from("lead_messages").select("created_at").eq("lead_id", lead.id).eq("direction", "in").order("created_at", { ascending: false }).limit(1).maybeSingle();
    if (last && Date.now() - Date.parse(last.created_at) < 3 * 60_000) {
      const { data: was } = await db.from("leads").select("id, first_name, phone").eq("id", before).maybeSingle();
      const number = was && (await numberOf(db, was));
      if (was && number) other = { first: was.first_name, code: cellCode(number) };
    }
  }
  if (pick || media || other) await say({ kind: "sent", name, photo: media > 0, other });
}

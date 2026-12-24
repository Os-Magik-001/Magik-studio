import "server-only";
import type { Db } from "@/lib/supabase/admin";
import { categoryOf, readPreferences } from "@/lib/preferences";
import { scopedClient } from "@/lib/supabase/agency";
import { stopWord } from "@/lib/crm/texts";
import type { Why } from "@/lib/crm/text-agent";
import { hookTexts, stepUrl, twilio, type Line } from "./line";
import { e164, readable } from "./number";

// Texts between the studio and its contacts, through the studio's own number at Twilio. A seller
// writes from a contact's page; the text is written down first, then handed to Twilio, which
// says later how it went (/api/phone/texted). Replies come to /api/phone/text: they join the
// conversation of the contact with that number (a new contact when nobody has it), and the
// sellers are told (on the cells of those who asked too: cells.ts).

const E164 = /^\+[1-9]\d{6,14}$/;

// fromCell: written on a cell, not in the CRM. byAgent: by the text agent, on its own.
export type TextLine = { id: string; direction: "out" | "in"; body: string; media: number; status: string; error: string | null; sellerId: string | null; at: string; unread: boolean; fromCell: boolean; byAgent: boolean };
export type Conversation = { lines: TextLine[]; stopped: boolean };

// A contact's texts, oldest first (the last 100), and whether they asked for no more. Null: no
// such contact in this studio.
export async function readConversation(db: Db, leadId: string): Promise<Conversation | null> {
  const [{ data }, { data: lead }] = await Promise.all([
    db.from("lead_messages").select("id, direction, body, media, status, error, seller_id, read_at, created_at, from_cell, by_agent").eq("lead_id", leadId).order("created_at", { ascending: false }).limit(100),
    db.from("leads").select("texts_stopped_at").eq("id", leadId).maybeSingle(),
  ]);
  if (!lead) return null;
  const lines = (data ?? []).reverse().map((r): TextLine => ({ id: r.id, direction: r.direction === "in" ? "in" : "out", body: r.body, media: r.media, status: r.status, error: r.error, sellerId: r.seller_id, at: r.created_at, unread: r.direction === "in" && !r.read_at, fromCell: r.from_cell, byAgent: r.by_agent }));
  return { lines, stopped: !!lead.texts_stopped_at };
}

// The text agent (crm/text-agent-run.ts) leaves a contact alone from now on: they answered, or
// someone of the team took over.
export async function leaveLead(db: Db, leadId: string, why: Why) {
  await db.from("text_agent_leads").update({ status: "stopped", why, next_at: null }).eq("lead_id", leadId).eq("status", "on");
}

export type Sent = { id: string; problem: string | null };

// Hands one text to Twilio. `problem`: why it didn't go (a code textProblem() reads), or null.
export async function sendText(agencyId: string, line: Line & { number: string }, text: { leadId: string; to: string; body: string; sellerId: string | null; fromCell?: boolean; byAgent?: boolean }, origin: string): Promise<Sent | null> {
  const db = scopedClient(agencyId);
  await hookTexts(agencyId, line, origin);
  const { data: row, error } = await db.from("lead_messages").insert({ lead_id: text.leadId, seller_id: text.sellerId, direction: "out", number: text.to, body: text.body, status: "sending", from_cell: !!text.fromCell, by_agent: !!text.byAgent }).select("id").maybeSingle();
  if (error || !row) {
    console.error("[texts] write", error?.message);
    return null;
  }
  // Someone of the team writes to them: the text agent leaves them alone.
  if (!text.byAgent) await leaveLead(db, text.leadId, "team");
  let problem: string | null = null;
  let sid: string | null = null;
  try {
    const res = await twilio<{ sid?: string; status?: string }>(line, "/Messages.json", {
      fields: { To: text.to, From: line.number, Body: text.body, StatusCallback: stepUrl(origin, agencyId, "texted", `&text=${row.id}`) },
    });
    if (res.ok && res.body?.sid) sid = res.body.sid;
    else {
      problem = res.status === 401 ? "20003" : String(res.body?.code ?? "");
      console.error("[texts] send", res.status, res.body?.code ?? "", (res.body?.message ?? "").slice(0, 200));
    }
  } catch (e) {
    console.error("[texts] send", e);
    problem = "unreached";
  }
  await db
    .from("lead_messages")
    .update(sid ? { status: "sent", provider_sid: sid } : { status: "failed", error: problem || null })
    .eq("id", row.id);
  // Twilio stops texting a number that answered STOP: the app hears it here if it missed the STOP.
  if (problem === "21610") await db.from("leads").update({ texts_stopped_at: new Date().toISOString() }).eq("id", text.leadId).is("texts_stopped_at", null);
  return { id: row.id, problem };
}

// How a text went, as Twilio tells it. A later word never undoes a final one.
export async function textWent(agencyId: string, id: string, fields: URLSearchParams) {
  const status = fields.get("MessageStatus") ?? fields.get("SmsStatus");
  const db = scopedClient(agencyId);
  if (status === "delivered") await db.from("lead_messages").update({ status: "delivered" }).eq("id", id).in("status", ["sending", "sent"]);
  else if (status === "undelivered" || status === "failed" || status === "canceled") await db.from("lead_messages").update({ status: "failed", error: fields.get("ErrorCode") || null }).eq("id", id).in("status", ["sending", "sent"]);
}

// Whose number this is: the contact last texted from or to it, or else the newest contact whose
// phone, however it was typed, is this number. Null: nobody's.
export async function contactFor(agencyId: string, number: string) {
  const db = scopedClient(agencyId);
  const { data: before } = await db.from("lead_messages").select("lead_id").eq("number", number).order("created_at", { ascending: false }).limit(1).maybeSingle();
  if (before) return before.lead_id;
  // The last four digits, however they were spaced, narrow the search; the full number decides.
  const { data } = await db.from("leads").select("id, phone").like("phone", `%${[...number.slice(-4)].join("%")}%`).order("created_at", { ascending: false }).limit(2000);
  return (data ?? []).find((l) => e164(l.phone) === number)?.id ?? null;
}

// A contact's text, as the team's cells get it (cells.ts).
export type Came = { leadId: string; ownerId: string | null; name: string; first: string; number: string; body: string; media: number; created: boolean; stop: boolean };

// A text someone sent the studio's number. Kept once (Twilio may send it twice). Says what came,
// for the cells; nothing when it was kept before or can't be kept.
export async function textCame(agencyId: string, fields: URLSearchParams): Promise<Came | undefined> {
  const from = e164(fields.get("From"));
  const sid = fields.get("MessageSid") ?? fields.get("SmsSid");
  if (!from || !E164.test(from) || !sid) return;
  const db = scopedClient(agencyId);
  const { data: seen } = await db.from("lead_messages").select("id").eq("provider_sid", sid).maybeSingle();
  if (seen) return;
  const body = (fields.get("Body") ?? "").trim().slice(0, 1600);
  const media = Math.min(Math.max(0, Math.round(Number(fields.get("NumMedia")) || 0)), 10);
  if (!body && !media) return;

  let leadId = await contactFor(agencyId, from);
  let created = false;
  if (!leadId) {
    // Someone the CRM doesn't know: a new contact, named by their number until a seller names them.
    const { data, error } = await db.from("leads").insert({ first_name: readable(from), business: readable(from), phone: from, source: "sms", status: "new" }).select("id").maybeSingle();
    if (error || !data) return void console.error("[texts] new contact", error?.message);
    leadId = data.id;
    created = true;
  }
  const word = stopWord(body);
  if (word) await db.from("leads").update({ texts_stopped_at: word === "stop" ? new Date().toISOString() : null }).eq("id", leadId);

  await leaveLead(db, leadId, word === "stop" ? "stop" : "replied");

  const { data: lead } = await db.from("leads").select("first_name, last_name, owner_id").eq("id", leadId).maybeSingle();
  // Told once for a burst: not again while an earlier reply from them is still unread.
  const { count: waiting } = await db.from("lead_messages").select("id", { count: "exact", head: true }).eq("lead_id", leadId).eq("direction", "in").is("read_at", null).gte("created_at", new Date(Date.now() - 30 * 60_000).toISOString());
  const { error } = await db.from("lead_messages").insert({ lead_id: leadId, direction: "in", number: from, body, media, status: "received", provider_sid: sid });
  if (error) {
    // The same reply, brought twice at once.
    if (error.code !== "23505") console.error("[texts] keep", error.message);
    return;
  }
  const name = [lead?.first_name, lead?.last_name].filter(Boolean).join(" ") || readable(from);
  if (!waiting) await tellText(agencyId, { name, owner: lead?.owner_id ?? null, body, media, created, stop: word === "stop" }).catch((e) => console.error("[texts] notice", e));
  return { leadId, ownerId: lead?.owner_id ?? null, name, first: (created ? null : lead?.first_name) || name, number: from, body, media, created, stop: word === "stop" };
}

// The contact's seller hears of a reply; a contact nobody owns, every seller and manager.
async function tellText(agencyId: string, text: { name: string; owner: string | null; body: string; media: number; created: boolean; stop: boolean }) {
  const db = scopedClient(agencyId);
  const { data: people } = await db.from("profiles").select("id, role, preferences, paused_at").in("role", ["admin", "seller"]);
  const ready = (people ?? []).filter((p) => !p.paused_at && !(readPreferences(p.preferences).muted ?? []).includes(categoryOf("crm_text")));
  const to = text.owner && ready.some((p) => p.id === text.owner) ? ready.filter((p) => p.id === text.owner) : ready;
  if (!to.length) return;
  const rows = to.map((p) => {
    const fr = (readPreferences(p.preferences).lang ?? "fr") === "fr";
    const title = text.stop ? (fr ? `${text.name} ne veut plus de textos` : `${text.name} wants no more texts`) : text.created ? (fr ? `Nouveau texto d'un numéro inconnu : ${text.name}` : `New text from an unknown number: ${text.name}`) : fr ? `Texto de ${text.name}` : `Text from ${text.name}`;
    const body = text.body || (fr ? `${text.media > 1 ? `${text.media} fichiers` : "Une photo ou un fichier"}` : `${text.media > 1 ? `${text.media} files` : "A picture or a file"}`);
    return { user_id: p.id, kind: "crm_text", title: title.slice(0, 200), body: body.slice(0, 300) };
  });
  await db.from("notifications").insert(rows);
}

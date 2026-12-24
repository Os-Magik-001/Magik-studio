import "server-only";
import { cache } from "react";
import { WELCOME, displayName, requireRole, type Viewer } from "@/lib/auth";
import { getBrand, requireApp } from "@/lib/brand-server";
import { clientFaces } from "@/lib/client-pictures";
import { onboardingFacts } from "@/lib/home";
import { mayHear } from "@/lib/phone/caller";
import { isReady, phoneLine } from "@/lib/phone/line";
import { e164 } from "@/lib/phone/number";
import type { Db } from "@/lib/supabase/admin";
import { agencyDb } from "@/lib/supabase/agency";
import { createClient } from "@/lib/supabase/server";
import { FOLLOW } from "./follow-data";
import { byNeed, isLate, isTopic, whyCall, type Facts, type Topic, type Why } from "./queue";
import { opening } from "./words";

// What the client service reads. The team's side is for the people who talk with clients: the
// managers, the client service, the sellers, and each editor with their own clients. A client only ever reads what
// clientService() gives them: never the notes, the recordings or what the team says of a call.

export const TEAM = ["admin", "support", "seller", "editor"] as const;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function serviceViewer(): Promise<{ viewer: Viewer; db: Db }> {
  await requireApp("service");
  const viewer = await requireRole(...TEAM);
  return { viewer, db: await agencyDb() };
}

// Read as the person themselves: only the clients they work with.
const PICK = "id, name, contact_name, phone, language, created_at";
export async function teamClient(id: string) {
  if (!UUID.test(id)) return null;
  const { data } = await (await createClient()).from("clients").select(PICK).eq("id", id).maybeSingle();
  return data;
}

// ---------------------------------------------------------------- the team's side

export type Line = {
  id: string;
  clientId: string;
  client: string;
  at: string;
  // How it went as written down, else how the network says it ended.
  outcome: string | null;
  status: string | null;
  incoming: boolean;
  by: string | null;
  seconds: number;
  notes: string | null;
  // The call that went through the studio's number, when it was recorded. `mine`: this person may
  // hear it.
  record: { id: string; state: "waiting" | "working" | "done" | "failed" | "none" | null; summary: string | null; mine: boolean; sound: boolean } | null;
};
export type Fact =
  | { key: "approval"; script: boolean; title: string; since: string; href?: string }
  | { key: "shoot"; at: string }
  | { key: "videos"; open: number; delivered: number; href?: string }
  | { key: "invoice"; number: string; cents: number; currency: string; late: boolean; href?: string }
  | { key: "rating"; overall: number }
  | { key: "setup"; href?: string };
export type ServiceClient = {
  id: string;
  name: string;
  contact: string | null;
  phone: string | null;
  face: string | null;
  why: Why | null;
  late: boolean;
  // What the call is about, in their words.
  topic: Topic | null;
  note: string | null;
  opening: string;
  // A teammate on the phone with them right now.
  busyWith: string | null;
  facts: Fact[];
  lines: Line[];
  // Where the client's own page is, for this person. The client service has none: the card leads
  // to all it follows.
  href: string | null;
};
export type Desk = { clients: ServiceClient[]; now: number; planned: number; hello: number };

const MINUTE = 60_000;
const DAY = 86_400_000;
const latest = (...times: (string | null | undefined)[]) => times.filter((x): x is string => !!x).sort().at(-1) ?? null;
const group = <T,>(rows: T[] | null, key: (row: T) => string | null) => {
  const map = new Map<string, T[]>();
  for (const row of rows ?? []) {
    const k = key(row);
    if (k) map.set(k, [...(map.get(k) ?? []), row]);
  }
  return map;
};

const CALLS = "id, client_id, staff_id, outcome, seconds, notes, called_at, phone_call_id, staff:profiles!support_calls_staff_id_fkey(full_name, email)";
const RINGS = "id, client_id, seller_id, direction, status, seconds, created_at, recording_sid, summary, summary_state, seller:profiles!phone_calls_seller_id_fkey(full_name, email)";
const askCalls = (db: Db) => db.from("support_calls").select(CALLS).order("called_at", { ascending: false }).limit(1000);
const askRings = (db: Db) => db.from("phone_calls").select(RINGS).not("client_id", "is", null).order("created_at", { ascending: false }).limit(1000);
type Written = NonNullable<Awaited<ReturnType<typeof askCalls>>["data"]>[number];
type Rung = NonNullable<Awaited<ReturnType<typeof askRings>>["data"]>[number];

// The calls with each client, the written ones and the ones only the network knows of, the
// latest first.
function linesOf(calls: Written[], rings: Rung[], name: string, viewer: Viewer): Line[] {
  const ringOf = new Map(rings.map((r) => [r.id, r]));
  const written = new Set(calls.map((c) => c.phone_call_id).filter(Boolean));
  const record = (r: Rung | undefined): Line["record"] => (r && (r.recording_sid || r.summary_state) ? { id: r.id, state: r.summary_state as NonNullable<Line["record"]>["state"], summary: r.summary, mine: mayHear(viewer, r), sound: !!r.recording_sid } : null);
  return [
    ...calls.map((c) => ({ id: c.id, clientId: c.client_id, client: name, at: c.called_at, outcome: c.outcome, status: null, incoming: false, by: c.staff ? displayName(c.staff) : null, seconds: c.seconds, notes: c.notes, record: record(ringOf.get(c.phone_call_id ?? "")) })),
    // Still being placed, or never left: nothing to say about it.
    ...rings.filter((r) => !written.has(r.id) && r.status !== "starting" && (r.status !== "ringing" || r.direction === "in")).map((r) => ({ id: r.id, clientId: r.client_id!, client: name, at: r.created_at, outcome: null, status: r.status, incoming: r.direction === "in", by: r.seller ? displayName(r.seller) : null, seconds: r.seconds, notes: null, record: record(r) })),
  ].sort((a, b) => b.at.localeCompare(a.at));
}

// Every client of this person with whether to call them, and all there is to know before the
// call. The ones to call first, then the others by name.
export const loadDesk = cache(async (viewer: Viewer, now: number): Promise<Desk> => {
  const [supabase, db, brand] = await Promise.all([createClient(), agencyDb(), getBrand()]);
  const money = viewer.role !== "editor";
  const none = Promise.resolve({ data: null });
  const [{ data: clients }, { data: requests }, { data: closed }, { data: calls }, { data: rings }, { data: people }, { data: questions }, { data: videos }, { data: ratings }, { data: invoices }, setups, faces] = await Promise.all([
    supabase.from("clients").select(PICK).order("name").limit(1000),
    db.from("support_requests").select("client_id, source, topic, note, phone, call_at, created_at").eq("status", "open").limit(1000),
    db.from("support_requests").select("client_id, closed_at").eq("status", "done").order("closed_at", { ascending: false }).limit(1000),
    askCalls(db),
    askRings(db),
    db.from("profiles").select("id, client_id").eq("role", "client").limit(1000),
    db.from("help_requests").select("user_id, body, created_at").eq("status", "open").order("created_at").limit(500),
    db
      .from("videos")
      .select("id, title, client_id, status, updated_at, scripts(status, updated_at), versions(number, status, sent_at, created_at), shoots(starts_at)")
      .eq("internal", false)
      .not("client_id", "is", null)
      .order("updated_at", { ascending: false })
      .limit(1000),
    db.from("shoot_ratings").select("client_id, overall, arrival, created_at").eq("held", true).order("created_at", { ascending: false }).limit(500),
    money ? db.from("invoices").select("id, client_id, number, status, due_on, total_cents, currency").in("status", ["issued", "sent"]).gt("total_cents", 0).order("due_on").limit(1000) : none,
    money ? onboardingFacts(viewer.role === "support" ? db : undefined) : [],
    clientFaces(),
  ]);

  const requestOf = new Map((requests ?? []).map((r) => [r.client_id, r]));
  const closedAt = new Map<string, string>();
  for (const r of closed ?? []) if (r.closed_at && !closedAt.has(r.client_id)) closedAt.set(r.client_id, r.closed_at);
  const callsOf = group(calls, (c) => c.client_id);
  const ringsOf = group(rings, (r) => r.client_id);
  const companyOf = new Map((people ?? []).map((p) => [p.id, p.client_id]));
  const questionsOf = group(questions, (q) => (q.user_id ? (companyOf.get(q.user_id) ?? null) : null));
  const videosOf = group(videos, (v) => v.client_id);
  const ratingOf = group(ratings, (r) => r.client_id);
  const invoicesOf = group(invoices, (i) => i.client_id);
  const setupOf = new Map(setups.map((s) => [s.client.id, s]));
  const day = new Date(now).toISOString().slice(0, 10);
  const caller = displayName(viewer).split(/\s+/)[0];
  const files = viewer.role !== "support";
  const follows = FOLLOW.includes(viewer.role);

  const rows = (clients ?? []).map((c): ServiceClient => {
    const request = requestOf.get(c.id) ?? null;
    const mine = callsOf.get(c.id) ?? [];
    const rang = ringsOf.get(c.id) ?? [];
    // Tried: the team did something about them. Talked: they had a word.
    const settled = closedAt.get(c.id);
    const tried = latest(settled, mine[0]?.called_at);
    const answered = rang.find((r) => r.direction === "in" && r.status === "completed");
    const talked = latest(settled, mine.find((x) => x.outcome === "solved" || x.outcome === "follow_up")?.called_at, answered?.created_at);
    // A call still ringing after three minutes was let go.
    const missed = rang.find((r) => r.direction === "in" && r.status !== "completed" && (r.status !== "ringing" || now - Date.parse(r.created_at) > 3 * MINUTE));
    const question = (questionsOf.get(c.id) ?? []).find((q) => !tried || q.created_at > tried);

    const films = videosOf.get(c.id) ?? [];
    const waiting = films
      .flatMap((v) => {
        const cut = [...v.versions].sort((a, b) => b.number - a.number)[0];
        if (v.scripts?.status === "client_review" && (v.status === "script" || v.status === "shoot")) return [{ script: true, title: v.title, since: v.scripts.updated_at, id: v.id, href: `/videos/${v.id}` }];
        return cut?.status === "client_review" ? [{ script: false, title: v.title, since: cut.sent_at ?? cut.created_at, id: v.id, href: `/review/${v.id}` }] : [];
      })
      .sort((a, b) => a.since.localeCompare(b.since));
    const shoots = films.flatMap((v) => v.shoots.map((s) => s.starts_at)).filter((at) => Date.parse(at) > now).sort();
    const delivered = films.filter((v) => v.status === "delivered");
    const rating = ratingOf.get(c.id)?.[0] ?? null;
    const bill = invoicesOf.get(c.id)?.[0] ?? null;
    const overdue = !!bill?.due_on && bill.due_on < day;
    const setup = setupOf.get(c.id);
    const stuck = setup?.waiting === "client" ? (setup.facts.invite?.sent_at ?? setup.createdAt) : null;

    const facts: Facts = {
      createdAt: c.created_at,
      request: request && { source: request.source, callAt: request.call_at, createdAt: request.created_at },
      missed: missed && (!tried || missed.created_at > tried) && (!answered || missed.created_at > answered.created_at) ? missed.created_at : null,
      question: question?.created_at ?? null,
      lastTalk: talked,
      rating: rating && { at: rating.created_at, overall: rating.overall, arrival: rating.arrival },
      nextShoot: shoots[0] ?? null,
      approvalSince: waiting[0]?.since ?? null,
      setupSince: stuck,
      invoiceDue: overdue ? `${bill!.due_on}T12:00:00.000Z` : null,
      firstDelivered: delivered.length === 1 ? delivered[0].updated_at : null,
    };
    const why = whyCall(facts, now);
    const topic = request && isTopic(request.topic) && (why?.reason === "asked" || why?.reason === "promised") ? request.topic : null;
    const busy = rang.find((r) => r.direction === "out" && r.status === "ringing" && r.seller_id !== viewer.id && now - Date.parse(r.created_at) < 60 * MINUTE);
    return {
      id: c.id,
      name: c.name,
      contact: c.contact_name,
      phone: request?.phone ?? c.phone,
      face: faces.get(c.id) ?? null,
      why,
      late: !!why && isLate(why, now),
      topic,
      note: why?.reason === "question" ? (question?.body ?? null) : why?.reason === "asked" ? (request?.note ?? null) : null,
      opening: opening(
        why?.reason ?? null,
        { client: c.contact_name?.trim().split(/\s+/)[0] || null, caller, studio: brand.studio, topic, title: waiting[0]?.title ?? null, script: !!waiting[0]?.script, invoice: bill?.number ?? null },
        c.language !== "en",
      ),
      busyWith: busy?.seller ? displayName(busy.seller).split(/\s+/)[0] : null,
      facts: [
        ...waiting.slice(0, 2).map((w) => ({ key: "approval" as const, script: w.script, title: w.title, since: w.since, href: follows ? `/service/videos/${w.id}` : undefined })),
        ...(shoots[0] ? [{ key: "shoot" as const, at: shoots[0] }] : []),
        ...(stuck ? [{ key: "setup" as const, href: WELCOME.includes(viewer.role) ? `/onboarding/${c.id}` : undefined }] : []),
        ...(bill ? [{ key: "invoice" as const, number: bill.number, cents: bill.total_cents, currency: bill.currency, late: overdue, href: `/invoices/${bill.id}` }] : []),
        ...(films.length ? [{ key: "videos" as const, open: films.length - delivered.length, delivered: delivered.length, href: follows ? `/service/videos?client=${c.id}` : undefined }] : []),
        ...(rating?.overall && now - Date.parse(rating.created_at) < 60 * DAY ? [{ key: "rating" as const, overall: rating.overall }] : []),
      ],
      lines: linesOf(mine, rang, c.name, viewer).slice(0, 8),
      href: !files ? null : viewer.role === "seller" ? `/onboarding/${c.id}` : `/clients/${c.id}`,
    };
  });
  rows.sort((a, b) => (a.why && b.why ? byNeed(a.why, b.why) : a.why ? -1 : b.why ? 1 : 0));
  const of = (section: string) => rows.filter((r) => r.why?.section === section).length;
  return { clients: rows, now: of("now"), planned: of("planned"), hello: of("hello") };
});

// Every call with this person's clients.
export async function loadHistory(viewer: Viewer, clientId?: string): Promise<Line[]> {
  const [supabase, db] = await Promise.all([createClient(), agencyDb()]);
  const [{ data: clients }, { data: calls }, { data: rings }] = await Promise.all([supabase.from("clients").select("id, name").limit(1000), askCalls(db), askRings(db)]);
  const callsOf = group(calls, (c) => c.client_id);
  const ringsOf = group(rings, (r) => r.client_id);
  return (clients ?? [])
    .filter((c) => !clientId || c.id === clientId)
    .flatMap((c) => linesOf(callsOf.get(c.id) ?? [], ringsOf.get(c.id) ?? [], c.name, viewer))
    .sort((a, b) => b.at.localeCompare(a.at))
    .slice(0, 300);
}

// ---------------------------------------------------------------- the client's side

export type ClientService = {
  // The call they asked for, or the one the studio promised.
  open: { topic: Topic | null; note: string | null; callAt: string | null; askedAt: string; mine: boolean } | null;
  // The number of the studio someone answers at.
  studioPhone: string | null;
  // Their own number, to be called at.
  phone: string | null;
  // The last call they had with the studio.
  lastAt: string | null;
};

export async function clientService(clientId: string, agencyId: string): Promise<ClientService> {
  const db = await agencyDb();
  const [{ data: open }, { data: client }, line, { data: settings }, { data: last }] = await Promise.all([
    db.from("support_requests").select("source, topic, note, phone, call_at, created_at").eq("client_id", clientId).eq("status", "open").maybeSingle(),
    db.from("clients").select("phone").eq("id", clientId).maybeSingle(),
    phoneLine(agencyId),
    db.from("studio_settings").select("phone").maybeSingle(),
    db.from("support_calls").select("called_at").eq("client_id", clientId).in("outcome", ["solved", "follow_up"]).order("called_at", { ascending: false }).limit(1).maybeSingle(),
  ]);
  const mine = open?.source === "client";
  return {
    open: open && { topic: isTopic(open.topic) ? open.topic : null, note: mine ? open.note : null, callAt: open.call_at, askedAt: open.created_at, mine },
    // The line only rings somewhere when the studio said where.
    studioPhone: isReady(line) && line.forwardTo ? line.number : e164(settings?.phone),
    phone: open?.phone ?? client?.phone ?? null,
    lastAt: last?.called_at ?? null,
  };
}

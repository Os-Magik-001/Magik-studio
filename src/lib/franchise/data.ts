import "server-only";
import { notFound } from "next/navigation";
import { getViewer } from "@/lib/auth";
import { isUnder, MAGIK } from "@/lib/brand";
import { getAgency } from "@/lib/brand-server";
import type { Database } from "@/lib/database.types";
import { linkState } from "@/lib/onboarding";
import { studioDay } from "@/lib/pay/shape";
import { createPlatformClient } from "@/lib/supabase/admin";
import { progress, type Facts } from "@/lib/franchise/steps";
import { lastMonths, shareOf, stateOf, type StatementState } from "@/lib/franchise/share";

// The franchises, read for two sides: the first agency's owner (the Franchises app) and the
// managers of one franchise (My franchise). Their tables belong to no agency, so everything here
// uses the platform's client; the two functions below decide who may ask.

export async function requireOwner() {
  const viewer = await getViewer();
  if (!viewer.platformAdmin) notFound();
  return viewer;
}

export async function requireFranchise() {
  const [viewer, agency] = await Promise.all([getViewer(), getAgency()]);
  if (viewer.role !== "admin" || !agency.franchise) notFound();
  return { viewer, agency };
}

type Row = Database["public"]["Tables"]["franchises"]["Row"];
export type Status = "setup" | "active" | "ended";
export type Month = { month: string; cents: number };

export type Franchise = {
  id: string;
  name: string;
  slug: string;
  domains: string[];
  city: string | null;
  status: Status;
  paused: boolean;
  // Works under the first studio's name and look.
  under: boolean;
  logo: string | null;
  contact: { name: string | null; email: string | null; phone: string | null; language: "fr" | "en" };
  share: number;
  startsOn: string | null;
  endedOn: string | null;
  launchedAt: string | null;
  notes: string | null;
  contract: { path: string; name: string; signedName: string | null; signedAt: string | null; onPaper: boolean } | null;
  signedAt: string | null;
  link: { state: "none" | "active" | "expired" | "used"; sentAt: string | null; openedAt: string | null; expiresAt: string | null };
  onlineAt: string | null;
  facts: Facts;
  steps: ReturnType<typeof progress>;
  currency: string;
  // What its clients paid, month by month, oldest first; the last one is running.
  months: Month[];
  // What the share comes to on what no statement counts yet.
  running: number;
  clients: number;
  given: number;
  videosOpen: number;
  videosOut: number;
  people: number;
  seenAt: string | null;
  movedAt: string | null;
  statements: Statement[];
};

export type Statement = { id: string; month: string; currency: string; received: number; share: number; shareCents: number; total: number; dueOn: string; sentAt: string | null; paidAt: string | null; state: StatementState };

const COLUMNS = "*, agencies!franchises_agency_id_fkey(id, slug, name, domains, brand, paused_at, studio_settings(currency))";

// Every franchise, or one. The running ones come first, then the ones being set up.
export async function loadFranchises(only?: string): Promise<Franchise[]> {
  const db = createPlatformClient();
  let ask = db.from("franchises").select(COLUMNS).order("created_at");
  if (only) ask = ask.eq("agency_id", only);
  const { data, error } = await ask;
  if (error) throw new Error(error.message);
  const rows = (data ?? []).filter((r) => r.agencies);
  if (!rows.length) return [];
  const ids = rows.map((r) => r.agency_id);
  const today = studioDay();
  const span = lastMonths(today, 6);
  const [{ data: figures }, { data: months }, { data: statements }, owed] = await Promise.all([
    db.rpc("franchise_figures", { p_agencies: ids }),
    db.rpc("franchise_months", { p_agencies: ids, p_from: span[0] }),
    db.from("franchise_statements").select("id, agency_id, month, currency, received_cents, share, share_cents, total_cents, due_on, sent_at, paid_at").in("agency_id", ids).order("month", { ascending: false }).limit(500),
    Promise.all(ids.map((id) => db.rpc("franchise_owed", { p_agency: id, p_until: new Date().toISOString() }).then((r) => r.data ?? []))),
  ]);
  const order: Record<string, number> = { active: 0, setup: 1, ended: 2 };
  return rows
    .map((r, i): Franchise => {
      const a = r.agencies!;
      const f = figures?.find((x) => x.agency_id === r.agency_id);
      const currency = a.studio_settings?.currency || "CAD";
      const facts = factsOf(r, f);
      const paid = months?.filter((m) => m.agency_id === r.agency_id && m.currency === currency) ?? [];
      const mark = (a.brand as { logos?: { mark?: string | null } } | null)?.logos?.mark ?? null;
      const link = r.link_hash ? linkState({ sent_at: r.link_sent_at, opened_at: r.link_opened_at, used_at: r.link_used_at, expires_at: r.link_expires_at!, revoked_at: null }) : "none";
      return {
        id: r.agency_id,
        name: a.name,
        slug: a.slug,
        domains: a.domains,
        city: r.city,
        status: r.status as Status,
        paused: !!a.paused_at,
        under: isUnder(a),
        // Its own, even when its space carries the first studio's: it tells the franchises apart.
        logo: mark,
        contact: { name: r.contact_name, email: r.email, phone: r.phone, language: r.language === "en" ? "en" : "fr" },
        share: Number(r.share),
        startsOn: r.starts_on,
        endedOn: r.ended_on,
        launchedAt: r.launched_at,
        notes: r.notes,
        contract: r.contract_path ? { path: r.contract_path, name: r.contract_name ?? "contrat.pdf", signedName: r.signed_name, signedAt: r.signed_at, onPaper: r.signed_outside } : null,
        signedAt: r.signed_at,
        link: { state: link === "revoked" ? "none" : link, sentAt: r.link_sent_at, openedAt: r.link_opened_at, expiresAt: r.link_expires_at },
        onlineAt: r.online_at,
        facts,
        steps: progress(facts),
        currency,
        months: span.map((month) => ({ month, cents: Number(paid.find((m) => m.month === month)?.received_cents ?? 0) })),
        running: shareOf(owed[i].filter((o) => o.currency === currency).reduce((n, o) => n + Number(o.amount_cents), 0), Number(r.share)),
        clients: Number(f?.clients ?? 0),
        given: Number(f?.given ?? 0),
        videosOpen: Number(f?.videos_open ?? 0),
        videosOut: Number(f?.videos_out ?? 0),
        people: Number(f?.people ?? 0),
        seenAt: f?.seen_at ?? null,
        movedAt: f?.moved_at ?? null,
        statements: (statements ?? [])
          .filter((s) => s.agency_id === r.agency_id)
          .map((s) => ({ id: s.id, month: s.month, currency: s.currency, received: Number(s.received_cents), share: Number(s.share), shareCents: Number(s.share_cents), total: Number(s.total_cents), dueOn: s.due_on, sentAt: s.sent_at, paidAt: s.paid_at, state: stateOf(s, today) })),
      };
    })
    .sort((a, b) => order[a.status] - order[b.status] || b.months.at(-1)!.cents - a.months.at(-1)!.cents || a.name.localeCompare(b.name));
}

export const loadFranchise = async (id: string): Promise<Franchise | null> => (/^[0-9a-f-]{36}$/i.test(id) ? ((await loadFranchises(id))[0] ?? null) : null);

type Figures = Database["public"]["Functions"]["franchise_figures"]["Returns"][number];

function factsOf(r: Row, f?: Figures): Facts {
  return {
    contact: !!r.contact_name && !!r.email,
    contractFile: !!r.contract_path,
    signed: !!r.signed_at,
    online: !!r.online_at,
    linkSent: !!r.link_sent_at,
    linkMade: !!r.link_hash,
    linkUsed: !!r.link_used_at,
    managers: Number(f?.managers ?? 0),
    business: !!f?.business,
    packs: Number(f?.packs ?? 0),
    payments: !!f?.payments,
    paymentsLater: !!r.payments_skipped_at,
    people: Number(f?.people ?? 0),
    teamLater: !!r.team_skipped_at,
  };
}

// ---------------------------------------------------------------- what happens there

export type Event = { at: string; kind: "client" | "given" | "paid" | "sent" | "approved" | "signed" | "shoot" | "person"; who: string; what?: string; cents?: number; currency?: string };

// Its latest news, from what its people did: nothing is written down apart.
export async function loadActivity(id: string, first = 14): Promise<Event[]> {
  const db = createPlatformClient();
  const latest = 10;
  const [clients, paid, sent, approved, contracts, shoots, people] = await Promise.all([
    db.from("clients").select("name, created_at, given_at").eq("agency_id", id).order("created_at", { ascending: false }).limit(200),
    db.from("invoices").select("paid_at, subtotal_cents, currency, clients(name)").eq("agency_id", id).eq("status", "paid").not("paid_at", "is", null).order("paid_at", { ascending: false }).limit(latest),
    db.from("versions").select("sent_at, videos!inner(title, internal, clients(name))").eq("agency_id", id).eq("videos.internal", false).not("sent_at", "is", null).order("sent_at", { ascending: false }).limit(latest),
    db.from("versions").select("decided_at, videos!inner(title, internal, clients(name))").eq("agency_id", id).eq("videos.internal", false).eq("status", "approved").not("decided_at", "is", null).order("decided_at", { ascending: false }).limit(latest),
    db.from("contracts").select("signed_at, clients(name)").eq("agency_id", id).not("signed_at", "is", null).order("signed_at", { ascending: false }).limit(latest),
    db.from("shoots").select("created_at, videos(title, clients(name))").eq("agency_id", id).order("created_at", { ascending: false }).limit(latest),
    db.from("profiles").select("full_name, email, created_at").eq("agency_id", id).neq("role", "client").order("created_at", { ascending: false }).limit(latest),
  ]);
  const out: Event[] = [];
  for (const c of clients.data ?? []) out.push(c.given_at ? { at: c.given_at, kind: "given", who: c.name } : { at: c.created_at, kind: "client", who: c.name });
  for (const i of paid.data ?? []) out.push({ at: i.paid_at!, kind: "paid", who: i.clients?.name ?? "", cents: i.subtotal_cents, currency: i.currency });
  for (const v of sent.data ?? []) out.push({ at: v.sent_at!, kind: "sent", who: v.videos.clients?.name ?? "", what: v.videos.title });
  for (const v of approved.data ?? []) out.push({ at: v.decided_at!, kind: "approved", who: v.videos.clients?.name ?? "", what: v.videos.title });
  for (const c of contracts.data ?? []) out.push({ at: c.signed_at!, kind: "signed", who: c.clients?.name ?? "" });
  for (const s of shoots.data ?? []) out.push({ at: s.created_at, kind: "shoot", who: s.videos?.clients?.name ?? "", what: s.videos?.title });
  for (const p of people.data ?? []) out.push({ at: p.created_at, kind: "person", who: p.full_name || p.email });
  return out.sort((a, b) => b.at.localeCompare(a.at)).slice(0, first);
}

export type Person = { id: string; name: string; role: Database["public"]["Enums"]["user_role"]; paused: boolean; seenAt: string | null };

export async function loadPeople(id: string): Promise<Person[]> {
  const db = createPlatformClient();
  const [{ data: people }, { data: seen }] = await Promise.all([
    db.from("profiles").select("id, full_name, email, role, paused_at").eq("agency_id", id).neq("role", "client").order("created_at"),
    db.rpc("last_seen", { p_agencies: [id] }),
  ]);
  const at = new Map((seen ?? []).map((s) => [s.user_id, s.seen_at]));
  return (people ?? [])
    .map((p) => ({ id: p.id, name: p.full_name || p.email, role: p.role, paused: !!p.paused_at, seenAt: at.get(p.id) ?? null }))
    .sort((a, b) => (b.seenAt ?? "").localeCompare(a.seenAt ?? ""));
}

export type FranchiseClient = { id: string; name: string; given: boolean; givenAt: string | null; open: number; done: number; paid: number };

export async function loadClients(id: string, currency: string): Promise<FranchiseClient[]> {
  const db = createPlatformClient();
  const [{ data: clients }, { data: paid }] = await Promise.all([
    db.from("clients").select("id, name, from_agency_id, given_at, videos(status, internal)").eq("agency_id", id).order("name").limit(1000),
    db.from("invoices").select("client_id, subtotal_cents").eq("agency_id", id).eq("status", "paid").eq("currency", currency).limit(1000),
  ]);
  return (clients ?? []).map((c) => {
    const videos = c.videos.filter((v) => !v.internal);
    return {
      id: c.id,
      name: c.name,
      given: !!c.from_agency_id,
      givenAt: c.given_at,
      open: videos.filter((v) => v.status !== "delivered").length,
      done: videos.filter((v) => v.status === "delivered").length,
      paid: (paid ?? []).filter((i) => i.client_id === c.id).reduce((n, i) => n + i.subtotal_cents, 0),
    };
  });
}

// An hour's link to its contract, for whoever may read it.
export async function contractLink(f: Franchise): Promise<string | null> {
  if (!f.contract) return null;
  const { data } = await createPlatformClient().storage.from("contracts").createSignedUrl(f.contract.path, 3600);
  return data?.signedUrl ?? null;
}

// The first agency's own clients, to hand over.
export async function ownClients(agencyId: string) {
  const db = createPlatformClient();
  const [{ data }, { data: owed }] = await Promise.all([
    db.from("clients").select("id, name, videos(status, internal)").eq("agency_id", agencyId).order("name").limit(1000),
    db.from("invoices").select("client_id").eq("agency_id", agencyId).in("status", ["issued", "sent"]).limit(1000),
  ]);
  return (data ?? []).map((c) => ({
    id: c.id,
    name: c.name,
    open: c.videos.filter((v) => !v.internal && v.status !== "delivered").length,
    owed: (owed ?? []).filter((i) => i.client_id === c.id).length,
  }));
}

// The running franchises, which a client can be given to.
export async function openFranchises() {
  const { data } = await createPlatformClient().from("franchises").select("agency_id, city, agencies!franchises_agency_id_fkey(name)").eq("status", "active").order("created_at");
  return (data ?? []).map((f) => ({ id: f.agency_id, name: f.agencies?.name ?? "", city: f.city }));
}

// The studios already here that could become a franchise.
export async function plainAgencies() {
  const db = createPlatformClient();
  const [{ data: agencies }, { data: franchises }] = await Promise.all([db.from("agencies").select("id, name, slug, domains").neq("slug", MAGIK.slug).order("name"), db.from("franchises").select("agency_id, status")]);
  const taken = new Set((franchises ?? []).filter((f) => f.status !== "ended").map((f) => f.agency_id));
  return (agencies ?? []).filter((a) => !taken.has(a.id)).map((a) => ({ id: a.id, name: a.name, domain: a.domains[0] ?? "" }));
}

// Who the franchises answer to, for their own page and their statements.
export async function house() {
  const { data } = await createPlatformClient().from("agencies").select("id, name, studio_settings(business_name, address, email, phone, website, taxes, payment_instructions)").eq("slug", MAGIK.slug).single();
  if (!data) throw new Error("No first agency.");
  return { id: data.id, name: data.studio_settings?.business_name || data.name, ...data.studio_settings };
}

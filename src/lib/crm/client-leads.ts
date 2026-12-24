import "server-only";
import type { Viewer } from "@/lib/auth";
import { getBrand } from "@/lib/brand-server";
import { clientFaces } from "@/lib/client-pictures";
import { getT } from "@/lib/i18n-server";
import type { T } from "@/lib/i18n";
import { agencyDb } from "@/lib/supabase/agency";
import type { Db } from "@/lib/supabase/admin";
import { originOf } from "./origin";
import { fullName } from "./types";

// Whose lead is whose. A Page whose forms feed the CRM belongs to one of the studio's clients or
// to the studio itself (lead_sources.client_id, chosen in CRM > Meta ads): the leads it brings
// are that client's. Every other lead is the studio's. A client sees their own leads and where
// each one stands, never the phone, the notes or the calls, which stay in the CRM.

export type LeadRow = {
  id: string;
  // A client's id, or "studio".
  group: string;
  name: string;
  status: string;
  at: string;
  // "Instagram ad", and which one.
  from: string;
  detail: string | null;
  platform: "facebook" | "instagram" | null;
};
export type LeadGroup = { id: string; name: string; face: string | null; counts: Record<string, number>; total: number };
export type LeadsHome = { groups: LeadGroup[]; rows: LeadRow[]; staff: boolean; manager: boolean; connected: boolean };

// The API hands out a thousand rows at a time.
const PART = 1000;
export async function everyRow<R>(ask: (from: number, to: number) => PromiseLike<{ data: R[] | null }>, parts = 5): Promise<R[]> {
  const out: R[] = [];
  for (let i = 0; i < parts; i++) {
    const { data } = await ask(i * PART, (i + 1) * PART - 1);
    out.push(...(data ?? []));
    if ((data?.length ?? 0) < PART) break;
  }
  return out;
}

// The client each Page's leads belong to (null: the studio's own).
export async function pageOwners(db: Db) {
  const { data } = await db.from("lead_sources").select("page_id, client_id, active").limit(500);
  return { owner: new Map((data ?? []).map((s) => [s.page_id, s.client_id])), active: (data ?? []).filter((s) => s.active) };
}

export const mayFollowLeads = (viewer: Viewer) => viewer.role === "admin" || viewer.role === "seller" || (viewer.role === "client" && !!viewer.clientId);

// The desktop shows this many of each state for each client: the CRM has them all.
const SHOWN = 40;

// Null: not for this person, or a client whose Pages bring no lead here.
export async function leadsHome(viewer: Viewer): Promise<LeadsHome | null> {
  if (!mayFollowLeads(viewer)) return null;
  const [t, brand] = await Promise.all([getT(), getBrand()]);
  if (brand.hiddenApps.includes("crm")) return null;
  const db = await agencyDb();
  const staff = viewer.role !== "client";
  const { owner, active } = await pageOwners(db);
  const mine = staff ? null : [...owner].filter(([, client]) => client === viewer.clientId).map(([page]) => page);
  if (mine && !mine.length) return null;

  const forms = await everyRow((from, to) => {
    const ask = db.from("meta_leads").select("lead_id, page_id, form_name, ad_name, platform, organic, created_at");
    return (mine ? ask.in("page_id", mine) : ask).order("created_at", { ascending: false }).order("id").range(from, to);
  });
  // Newest first: the last form a person sent says whose lead they are now.
  const form = new Map<string, (typeof forms)[number]>();
  for (const f of forms) if (!form.has(f.lead_id)) form.set(f.lead_id, f);

  const PICK = "id, first_name, last_name, status, source, created_at, answers";
  const people = mine
    ? (await Promise.all(chunks([...form.keys()], 150).map((ids) => db.from("leads").select(PICK).in("id", ids)))).flatMap((r) => r.data ?? [])
    : await everyRow((from, to) => db.from("leads").select(PICK).order("created_at", { ascending: false }).order("id").range(from, to));

  const rows = people
    .map((p) => {
      const f = form.get(p.id) ?? null;
      return leadRow(p, f, (f && owner.get(f.page_id)) || "studio", t);
    })
    .sort((a, b) => b.at.localeCompare(a.at));

  const groups = new Map<string, LeadGroup>();
  if (staff) {
    const faces = await clientFaces();
    const clients = [...new Set([...rows.map((r) => r.group), ...active.map((s) => s.client_id ?? "studio")])];
    const ids = clients.filter((c) => c !== "studio");
    const { data: names } = ids.length ? await db.from("clients").select("id, name").in("id", ids) : { data: [] };
    groups.set("studio", { id: "studio", name: t("The studio", "Le studio"), face: null, counts: {}, total: 0 });
    for (const c of (names ?? []).sort((a, b) => a.name.localeCompare(b.name))) groups.set(c.id, { id: c.id, name: c.name, face: faces.get(c.id) ?? null, counts: {}, total: 0 });
  } else groups.set(viewer.clientId!, { id: viewer.clientId!, name: "", face: null, counts: {}, total: 0 });

  const kept: LeadRow[] = [];
  for (const r of rows) {
    const g = groups.get(r.group);
    if (!g) continue;
    g.total++;
    g.counts[r.status] = (g.counts[r.status] ?? 0) + 1;
    if (g.counts[r.status] <= SHOWN) kept.push(r);
  }
  // The studio itself is only one of the names when it has leads of its own, or nobody else has.
  const shown = [...groups.values()].filter((g) => g.id !== "studio" || g.total > 0 || groups.size === 1);
  return { groups: shown, rows: kept, staff, manager: viewer.role === "admin", connected: active.length > 0 };
}

export const chunks = <X,>(items: X[], size: number) => Array.from({ length: Math.ceil(items.length / size) }, (_, i) => items.slice(i * size, i * size + size));

type Person = { id: string; first_name: string; last_name: string | null; status: string; source: string | null; created_at: string; answers: unknown };
type Form = { form_name: string | null; ad_name: string | null; platform: string | null; organic: boolean; created_at: string };

export function leadRow(p: Person, f: Form | null, group: string, t: T): LeadRow {
  const fromQuiz = !!p.answers && typeof p.answers === "object" && Object.keys(p.answers).length > 0;
  const origin = originOf({ source: p.source, fromQuiz }, f && { ...f, answers: [] });
  return { id: p.id, group, name: fullName(p), status: p.status, at: f?.created_at ?? p.created_at, from: t(origin.name), detail: origin.detail, platform: origin.platform };
}

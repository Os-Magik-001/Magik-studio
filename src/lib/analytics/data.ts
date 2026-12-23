import "server-only";
import { createClient } from "@/lib/supabase/server";
import { agencyDb } from "@/lib/supabase/agency";
import { type Pillar } from "./advice";
import { STALE_MS } from "./sync";
import { addDays, today, validZone } from "./time";
import { KIND, isKind, type AccountRow, type DayMetrics, type DayRow, type PostKind, type PostMetrics, type PostRow, type Provider, type Scope } from "./types";

// What the Analytics screens read. Pages, days, posts and lists come through the signed-in
// person's own access (the database only returns what they may see); the sign-ins themselves
// are read by the server, without their keys.

export type Connection = { id: string; provider: Provider; label: string; status: string; error: string | null; createdAt: string };

const CLAIM_MS = 10 * 60_000;

export async function loadPages(scope: Scope): Promise<{ accounts: AccountRow[]; connections: Connection[] }> {
  const supabase = await createClient();
  const db = await agencyDb();
  let accountsQuery = supabase.from("analytics_accounts").select("id, connection_id, client_id, kind, external_id, name, handle, url, picture_url, active, followers, timezone, synced_at, sync_error, sync_started_at").order("created_at");
  let connectionsQuery = db.from("analytics_connections").select("id, provider, label, status, error, created_at").order("created_at");
  if (scope.clientId) {
    accountsQuery = accountsQuery.eq("client_id", scope.clientId);
    connectionsQuery = connectionsQuery.eq("client_id", scope.clientId);
  } else {
    accountsQuery = accountsQuery.is("client_id", null);
    connectionsQuery = connectionsQuery.is("client_id", null);
  }
  const [{ data: accounts }, { data: connections }] = await Promise.all([accountsQuery, connectionsQuery]);
  const provider = new Map((connections ?? []).map((c) => [c.id, c.provider]));
  const order = Object.keys(KIND);
  return {
    accounts: (accounts ?? [])
      .filter((a) => isKind(a.kind))
      .map((a) => ({ ...a, kind: a.kind as AccountRow["kind"], sample: provider.get(a.connection_id) === "sample" }))
      .sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind)),
    connections: (connections ?? []).map((c) => ({ id: c.id, provider: c.provider as Provider, label: c.label, status: c.status, error: c.error, createdAt: c.created_at })),
  };
}

// The scope's time zone: its social pages' (set when they were connected), else the website's.
export const zoneOf = (accounts: AccountRow[]) => validZone((accounts.find((a) => KIND[a.kind].social && a.timezone !== "UTC") ?? accounts.find((a) => a.timezone !== "UTC"))?.timezone);

export const POST_COLUMNS = "id, account_id, kind, caption, url, thumbnail_url, picture_path, posted_at, seconds, metrics";
export type StoredPost = Omit<PostRow, "kind" | "seconds" | "metrics"> & { kind: string; seconds: number | null; metrics: unknown };
export const asPost = (p: StoredPost): PostRow => ({ ...p, kind: p.kind as PostKind, seconds: p.seconds === null ? null : Number(p.seconds), metrics: (p.metrics ?? {}) as PostMetrics });

export type Numbers = { days: DayRow[]; posts: PostRow[]; lists: Record<string, Record<string, unknown[]>> };

// These pages' numbers for each day from `from` on.
export async function loadDays(ids: string[], from: string): Promise<DayRow[]> {
  const supabase = await createClient();
  const days: DayRow[] = [];
  // The API hands out a thousand rows at a time.
  for (let page = 0; page < 12; page++) {
    const { data } = await supabase.from("analytics_days").select("account_id, day, metrics").in("account_id", ids).gte("day", from).order("day").order("account_id").range(page * 1000, page * 1000 + 999);
    for (const row of data ?? []) days.push({ account_id: row.account_id, day: row.day, metrics: (row.metrics ?? {}) as DayMetrics });
    if ((data?.length ?? 0) < 1000) break;
  }
  return days;
}

// Everything stored for these pages from `from` on.
export async function loadNumbers(accounts: AccountRow[], from: string): Promise<Numbers> {
  const ids = accounts.map((a) => a.id);
  if (!ids.length) return { days: [], posts: [], lists: {} };
  const supabase = await createClient();
  const [days, { data: posts }, { data: lists }] = await Promise.all([
    loadDays(ids, from),
    supabase.from("analytics_posts").select(POST_COLUMNS).in("account_id", ids).gte("posted_at", `${from}T00:00:00Z`).order("posted_at", { ascending: false }).limit(1000),
    supabase.from("analytics_breakdowns").select("account_id, key, rows").in("account_id", ids).limit(1000),
  ]);
  const byAccount: Numbers["lists"] = {};
  for (const row of lists ?? []) (byAccount[row.account_id] ??= {})[row.key] = Array.isArray(row.rows) ? (row.rows as unknown[]) : [];
  return {
    days,
    posts: (posts ?? []).map(asPost),
    lists: byAccount,
  };
}

// The content pillars of the client's strategy, when the studio wrote one: the plan takes its
// ideas from them.
export async function loadPillars(scope: Scope): Promise<Pillar[]> {
  if (!scope.clientId) return [];
  const { data } = await (await agencyDb()).from("brand_strategies").select("pillars, status").eq("client_id", scope.clientId).maybeSingle();
  if (!data || data.status !== "done" || !Array.isArray(data.pillars)) return [];
  return (data.pillars as unknown[])
    .filter((p): p is { name: string; ideas?: unknown } => !!p && typeof p === "object" && typeof (p as { name?: unknown }).name === "string")
    .map((p) => ({ name: p.name, ideas: Array.isArray(p.ideas) ? p.ideas.filter((i): i is string => typeof i === "string") : [] }));
}

// Where each page stands: being read right now, never read, or read a while ago.
export function freshness(accounts: AccountRow[], connections: Connection[] = []) {
  const now = Date.now();
  // Pages behind a sign-in that has ended wait for it to be connected again.
  const ended = new Set(connections.filter((c) => c.status !== "active").map((c) => c.id));
  const active = accounts.filter((a) => a.active && !ended.has(a.connection_id));
  const reading = active.filter((a) => a.sync_started_at && now - Date.parse(a.sync_started_at) < CLAIM_MS);
  const waiting = active.filter((a) => !a.synced_at && !a.sync_error);
  const stale = active.filter((a) => a.synced_at && now - Date.parse(a.synced_at) > STALE_MS);
  const latest = active.map((a) => (a.synced_at ? Date.parse(a.synced_at) : 0)).reduce((m, v) => Math.max(m, v), 0);
  return { busy: reading.length > 0 || waiting.length > 0, stale: stale.length > 0, latest: latest ? new Date(latest).toISOString() : null };
}

// The clients the person can open, for the team's picker, with whether each has pages.
export async function loadScopes() {
  const supabase = await createClient();
  const [{ data: clients }, { data: pages }] = await Promise.all([
    supabase.from("clients").select("id, name").order("name").limit(500),
    supabase.from("analytics_accounts").select("client_id").eq("active", true).limit(2000),
  ]);
  const withPages = new Set((pages ?? []).map((p) => p.client_id ?? "studio"));
  return { clients: (clients ?? []).map((c) => ({ id: c.id, name: c.name, pages: withPages.has(c.id) })), studio: withPages.has("studio") };
}

// The last full day in a zone, and how far back a screen needs numbers: twice the longest
// window it compares, plus a little.
export const lastDay = (zone: string) => addDays(today(zone), -1);

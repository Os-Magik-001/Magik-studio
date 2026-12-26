import "server-only";
import { after } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createPlatformClient, type Db } from "@/lib/supabase/admin";
import type { Viewer } from "@/lib/auth";
import type { Json } from "@/lib/database.types";
import { workerToken } from "@/lib/production";
import { seal } from "./secrets";
import { validZone } from "./time";
import type { Found, Provider, Scope } from "./types";

// Connecting pages: who may do it and for whom, where the provider sends its answer, and how a
// sign-in and the pages behind it are saved.

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Whose pages a request is about. A client only ever sees their own; the team picks a client
// they work with, or the studio itself. Null: not theirs to see.
export async function resolveScope(viewer: Viewer, wanted: string | null | undefined): Promise<(Scope & { name: string | null }) | null> {
  if (viewer.role === "client") return viewer.clientId ? { clientId: viewer.clientId, name: null } : null;
  if (viewer.role !== "admin" && viewer.role !== "editor") return null;
  if (!wanted || wanted === "studio") return { clientId: null, name: null };
  if (!UUID.test(wanted)) return null;
  // Through the person's own access: a client they can't open isn't found.
  const { data } = await (await createClient()).from("clients").select("id, name").eq("id", wanted).maybeSingle();
  return data ? { clientId: data.id, name: data.name } : null;
}

// Connecting, choosing and removing pages: the studio's managers, and a client for their own.
export const canManage = (viewer: Viewer, scope: Scope) => viewer.role === "admin" || (viewer.role === "client" && !!scope.clientId && scope.clientId === viewer.clientId);

// What goes to the provider and comes back: who asked, for whom, and the address to return to.
// `k: "calendar"`: a person connecting their own Google Calendar (lib/google-calendar.ts), who
// goes back to `b` afterwards. `k: "leads"`: the studio's manager connecting Meta for the leads of
// its lead ads (lib/crm/meta-leads.ts), who goes back to CRM > Meta ads. `k: "publish"`: Meta again,
// with the right to post trial reels (lib/trials), who goes back to Trial reels.
export type ConnectState = { u: string; a: string; c: string | null; p: "meta" | "google"; o: string; z: string; k?: "calendar" | "leads" | "publish"; b?: string };

// Meta and Google only answer at addresses registered with them. A studio that entered its own
// keys registered its own address. With the server's keys and CONNECT_ORIGIN set, every
// studio's sign-ins come back to that one address, which passes them on to the studio's own.
export const answerUrl = (current: string, provider: string, own: boolean) => `${(own ? current : process.env.CONNECT_ORIGIN || current).replace(/\/+$/, "")}/api/connect/${provider}/callback`;

// Is this address one of that agency's own? (Before an answer is passed on to it.)
export async function ownAddress(agencyId: string, origin: string) {
  let host: string;
  try {
    host = new URL(origin).hostname.toLowerCase();
  } catch {
    return false;
  }
  const { data } = await createPlatformClient().from("agencies").select("id").eq("id", agencyId).contains("domains", [host]).maybeSingle();
  return !!data;
}

type Signed = { externalId: string; label: string; keys: unknown; scopes: string[]; expiresAt?: string | null };

// Saves a sign-in (replacing the same person's earlier one) and the pages found behind it.
// A page that is the only one of its kind is turned on at once; when there are several, the
// person picks. Pages chosen before keep their choice. Returns whether anything is left to pick.
export async function saveConnection(db: Db, scope: Scope, provider: Provider, signed: Signed, found: Found[], by: string, zone: string) {
  let existing = db.from("analytics_connections").select("id").eq("provider", provider).eq("external_id", signed.externalId);
  existing = scope.clientId ? existing.eq("client_id", scope.clientId) : existing.is("client_id", null);
  const { data: before } = await existing.maybeSingle();
  const row = { label: signed.label.slice(0, 200), secrets: seal(signed.keys), scopes: signed.scopes, expires_at: signed.expiresAt ?? null, status: "active", error: null, connected_by: by };
  let connectionId = before?.id ?? null;
  if (connectionId) {
    const { error } = await db.from("analytics_connections").update(row).eq("id", connectionId);
    if (error) throw new Error(error.message);
  } else {
    const { data, error } = await db.from("analytics_connections").insert({ ...row, client_id: scope.clientId, provider, external_id: signed.externalId }).select("id").single();
    if (error || !data) throw new Error(error?.message ?? "connection");
    connectionId = data.id;
  }

  // Pages already followed for this client set the clock: a second sign-in reads in the same
  // time zone, whatever computer it is made from.
  let others = db.from("analytics_accounts").select("timezone").neq("kind", "website").neq("timezone", "UTC").limit(1);
  others = scope.clientId ? others.eq("client_id", scope.clientId) : others.is("client_id", null);
  const settled = (await others).data?.[0]?.timezone ?? zone;

  const { data: known } = await db.from("analytics_accounts").select("id, kind, external_id, active").eq("connection_id", connectionId);
  const knownBy = new Map((known ?? []).map((a) => [`${a.kind}:${a.external_id}`, a]));
  const perKind = new Map<string, number>();
  for (const f of found) perKind.set(f.kind, (perKind.get(f.kind) ?? 0) + 1);
  let toPick = false;
  for (const f of found) {
    const fields = { name: f.name.slice(0, 200), handle: f.handle ?? null, url: f.url ?? null, picture_url: f.picture ?? null, ...(f.followers != null ? { followers: f.followers } : {}), details: (f.details ?? {}) as Json };
    const old = knownBy.get(`${f.kind}:${f.externalId}`);
    if (old) {
      await db.from("analytics_accounts").update(fields).eq("id", old.id);
      continue;
    }
    const only = perKind.get(f.kind) === 1;
    if (!only) toPick = true;
    const { error } = await db.from("analytics_accounts").insert({ ...fields, connection_id: connectionId, client_id: scope.clientId, kind: f.kind, external_id: f.externalId, active: only, timezone: validZone(f.timezone ?? settled) });
    if (error) throw new Error(error.message);
  }
  return { connectionId, toPick };
}

// Asks this deployment to read numbers in the background: one client's pages (or the studio's),
// or, with no scope, the daily round. Returns whether the call went through.
export const callSync = (origin: string, scope?: { agency: string; client: string | null; olderThan?: number }) =>
  fetch(`${origin}/api/analytics/sync`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-magik-worker": workerToken(),
      ...(process.env.VERCEL_AUTOMATION_BYPASS_SECRET ? { "x-vercel-protection-bypass": process.env.VERCEL_AUTOMATION_BYPASS_SECRET } : {}),
    },
    body: JSON.stringify(scope ?? {}),
    cache: "no-store",
  }).then(
    (res) => res.ok,
    () => false,
  );

// The same, once the response has gone out.
export function syncSoon(origin: string, agency: string, client: string | null, olderThan = 0) {
  after(() => callSync(origin, { agency, client, olderThan }));
}

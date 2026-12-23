import "server-only";
import { cache } from "react";
import type { Viewer } from "@/lib/auth";
import { getT } from "@/lib/i18n-server";
import { siteOrigin } from "@/lib/invites";
import { createClient } from "@/lib/supabase/server";
import { agencyDb } from "@/lib/supabase/agency";
import { postCards, type PostCard } from "@/lib/analytics/cards";
import { indexDays, place, score, within } from "@/lib/analytics/compute";
import { syncSoon } from "@/lib/analytics/connect";
import { asPost, freshness, lastDay, loadDays, POST_COLUMNS, zoneOf, type Connection } from "@/lib/analytics/data";
import { headlines, type Headline } from "@/lib/analytics/headline";
import { pagePictures } from "@/lib/analytics/pictures";
import { STALE_MS } from "@/lib/analytics/sync";
import { addDays, daysEnding, shortDay } from "@/lib/analytics/time";
import { isKind, KIND, type AccountRow, type Kind, type Provider } from "@/lib/analytics/types";

// The clients' social pages as the studio's desktop shows them: for each client (and the
// studio's own pages), the last 28 days' headline numbers with their curves, and the posts that
// did best.

export const HOME_DAYS = 28;
// Past this many clients, a client's pages are only shown together (Analytics has each one).
const APART = 15;

export type SocialScope = {
  // A client's id, or "studio": what the Analytics app's address takes.
  id: string;
  name: string;
  face: string | null;
  kinds: Kind[];
  sample: boolean;
  // A sign-in has ended: the numbers have stopped.
  ended: boolean;
  labels: string[];
  // All its pages together, then each one on its own when there are several.
  views: SocialView[];
};
export type SocialView = { page: string | null; name: string; kind: Kind | null; face: string | null; headlines: Headline[]; posts: PostCard[] };
export type SocialHome = { scopes: SocialScope[]; missing: { id: string; name: string }[]; meta: boolean };

// The social pages the studio follows, with their pictures.
const socialPages = cache(async (agencyId: string) => {
  const supabase = await createClient();
  const { data } = await supabase
    .from("analytics_accounts")
    .select("id, connection_id, client_id, kind, external_id, name, handle, url, picture_url, active, followers, timezone, synced_at, sync_error, sync_started_at")
    .eq("active", true)
    .order("created_at")
    .limit(300);
  const pages = (data ?? []).filter((a) => isKind(a.kind) && KIND[a.kind].social).map((a) => ({ ...a, kind: a.kind as Kind, sample: false }) satisfies AccountRow);
  return { pages, faces: pages.length ? await pagePictures(agencyId, pages) : new Map<string, string>() };
});

const order = Object.keys(KIND);
const faceOf = (pages: AccountRow[], faces: Map<string, string>) => [...pages].sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind)).map((p) => faces.get(p.id)).find(Boolean) ?? null;

// Each client's face: the picture of their page.
export async function clientFaces(agencyId: string) {
  const { pages, faces } = await socialPages(agencyId);
  const out = new Map<string, string>();
  for (const id of new Set(pages.map((p) => p.client_id))) {
    const face = id && faceOf(pages.filter((p) => p.client_id === id), faces);
    if (id && face) out.set(id, face);
  }
  return out;
}

export async function socialHome(viewer: Viewer): Promise<SocialHome> {
  const [t, supabase, { pages, faces }] = await Promise.all([getT(), createClient(), socialPages(viewer.agencyId)]);
  const [{ data: clients }, { data: signIns }] = await Promise.all([
    supabase.from("clients").select("id, name").order("name").limit(500),
    pages.length ? (await agencyDb()).from("analytics_connections").select("id, provider, label, status, error, created_at").in("id", [...new Set(pages.map((p) => p.connection_id))]) : Promise.resolve({ data: [] }),
  ]);
  const connections: Connection[] = (signIns ?? []).map((c) => ({ id: c.id, provider: c.provider as Provider, label: c.label, status: c.status, error: c.error, createdAt: c.created_at }));
  const signIn = new Map(connections.map((c) => [c.id, c]));
  const groups = [{ id: null as string | null, name: t("The studio", "Le studio") }, ...(clients ?? [])]
    .map((c) => ({ ...c, accounts: pages.filter((p) => p.client_id === c.id).map((p) => ({ ...p, sample: signIn.get(p.connection_id)?.provider === "sample" })) }));
  const connected = groups.filter((g) => g.accounts.length);
  const missing = groups.filter((g) => g.id && !g.accounts.length).map((g) => ({ id: g.id!, name: g.name }));
  if (!connected.length) return { scopes: [], missing, meta: true };

  const ends = new Map(connected.map((g) => [g.id, lastDay(zoneOf(g.accounts))]));
  const ids = pages.map((p) => p.id);
  const oldest = [...ends.values()].sort()[0];
  const [days, { data: posts }] = await Promise.all([
    // The period, the one before it to compare with, and a few days for numbers that come late.
    loadDays(ids, addDays(oldest, -2 * HOME_DAYS - 6)),
    supabase.from("analytics_posts").select(POST_COLUMNS).in("account_id", ids).gte("posted_at", `${addDays(oldest, -HOME_DAYS)}T00:00:00Z`).order("posted_at", { ascending: false }).limit(1000),
  ]);
  const index = indexDays(days);
  const scopes = await Promise.all(
    connected.map(async (g): Promise<SocialScope> => {
      const end = ends.get(g.id)!;
      const zone = zoneOf(g.accounts);
      const period = daysEnding(end, HOME_DAYS);
      const mine = new Set(g.accounts.map((a) => a.id));
      const placed = place((posts ?? []).filter((p) => mine.has(p.account_id)).map(asPost), new Map(g.accounts.map((a) => [a.id, zone])));
      const best = within(placed, period).sort((a, b) => score(b) - score(a));
      const byId = new Map(g.accounts.map((a) => [a.id, a]));
      const view = async (accounts: AccountRow[], page: AccountRow | null): Promise<SocialView> => ({
        page: page?.id ?? null,
        name: page ? (page.handle ?? page.name) : g.name,
        kind: page?.kind ?? null,
        face: page ? (faces.get(page.id) ?? null) : null,
        headlines: headlines(index, accounts, end, HOME_DAYS, ["views", "reach", "interactions", "followers"], false),
        posts: await postCards(best.filter((p) => !page || p.account_id === page.id).slice(0, 6), [], byId, t),
      });
      const apart = g.accounts.length > 1 && connected.length <= APART ? g.accounts : [];
      return {
        id: g.id ?? "studio",
        name: g.name,
        face: faceOf(g.accounts, faces),
        kinds: order.filter((k) => g.accounts.some((a) => a.kind === k)) as Kind[],
        sample: g.accounts.some((a) => a.sample),
        ended: g.accounts.some((a) => signIn.get(a.connection_id)?.status === "expired"),
        labels: period.map((d) => shortDay(d, t.lang)),
        views: await Promise.all([view(g.accounts, null), ...apart.map((a) => view([a], a))]),
      };
    }),
  );

  // Numbers a few hours old are read again, a few clients at a time.
  const old = connected.filter((g) => {
    const f = freshness(g.accounts, connections);
    return f.stale && !f.busy;
  });
  if (old.length) {
    const origin = await siteOrigin();
    for (const g of old.slice(0, 4)) syncSoon(origin, viewer.agencyId, g.id, STALE_MS);
  }
  return { scopes, missing, meta: pages.every((p) => KIND[p.kind].provider === "meta") };
}

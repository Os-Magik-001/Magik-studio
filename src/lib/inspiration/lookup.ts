import "server-only";
import { agencyDb } from "@/lib/supabase/agency";
import { appKeys } from "@/lib/analytics/apps";
import { call, providerUrl, standIn } from "@/lib/analytics/http";
import type { MetaKeys } from "@/lib/analytics/meta";
import { unseal } from "@/lib/analytics/secrets";
import { parseVideoLink, type CreatorHit, type VideoLink } from "./links";

// What the platforms say about a creator or a video, best effort: every call is short and a
// failure only means less to show (the handle, the link). Only instagram.com, tiktok.com and
// Meta's Graph API are ever called, at addresses built here, never one a person typed.

const VERSION = process.env.META_GRAPH_VERSION || "v27.0";
const QUICK = 5_000;
// (or the test stand-in's own address)
const ours = (v: string) => !!standIn() && v.startsWith(`${standIn()}/`);
const https = (v: unknown) => (typeof v === "string" && (/^https:\/\/[^\s"'<>]+$/.test(v) || ours(v)) ? v.slice(0, 2000) : null);
const text = (v: unknown, max = 200) => (typeof v === "string" && v.trim() ? v.trim().slice(0, max) : null);

// A short TikTok link, followed (at most three hops, only inside tiktok.com) to the video's own.
export async function followTikTok(short: string): Promise<VideoLink> {
  let at = short;
  for (let hop = 0; hop < 3; hop++) {
    let res: Response;
    try {
      res = await fetch(at, { method: "GET", redirect: "manual", cache: "no-store", signal: AbortSignal.timeout(QUICK), headers: { "user-agent": "Mozilla/5.0 (link preview)" } });
    } catch {
      break;
    }
    const next = res.headers.get("location");
    void res.body?.cancel().catch(() => {});
    if (!next) break;
    let u: URL;
    try {
      u = new URL(next, at);
    } catch {
      break;
    }
    const host = u.hostname.toLowerCase();
    if (u.protocol !== "https:" || !(host === "tiktok.com" || host.endsWith(".tiktok.com"))) break;
    const parsed = parseVideoLink(u.toString());
    if ("url" in parsed) return parsed;
    if (!("short" in parsed)) break;
    at = parsed.short;
  }
  return { error: { en: "This TikTok link didn't open. Paste the video's full link.", fr: "Ce lien TikTok ne s'ouvre pas. Collez le lien complet de la vidéo." } };
}

export type VideoDetails = { title: string | null; author: string | null; handle: string | null; thumbnail: string | null };
const NOTHING: VideoDetails = { title: null, author: null, handle: null, thumbnail: null };

// TikTok's public oEmbed: title, author and a picture of the video.
export async function tiktokDetails(url: string): Promise<VideoDetails> {
  try {
    const { ok, body } = await call<Record<string, unknown> | null>(`https://www.tiktok.com/oembed?${new URLSearchParams({ url })}`, { timeout: QUICK });
    if (!ok || !body) return NOTHING;
    return { title: text(body.title, 300), author: text(body.author_name), handle: text(body.author_unique_id, 40)?.toLowerCase() ?? null, thumbnail: https(body.thumbnail_url) };
  } catch {
    return NOTHING;
  }
}

// Instagram's oEmbed goes through the studio's Meta app (Analytics, Pages, Set up), when it has
// one and Meta lets it read embeds.
export async function instagramDetails(agencyId: string, url: string): Promise<VideoDetails> {
  try {
    const app = (await appKeys(agencyId)).meta;
    if (!app) return NOTHING;
    const { ok, body } = await call<Record<string, unknown> | null>(
      providerUrl("graph.facebook.com", `/${VERSION}/instagram_oembed?${new URLSearchParams({ url, fields: "thumbnail_url,author_name", access_token: `${app.id}|${app.secret}` })}`),
      { timeout: QUICK },
    );
    if (!ok || !body) return NOTHING;
    const author = text(body.author_name, 40);
    return { title: null, author, handle: author && /^[a-z0-9._]{1,30}$/i.test(author) ? author.toLowerCase() : null, thumbnail: https(body.thumbnail_url) };
  } catch {
    return NOTHING;
  }
}

// An Instagram account that can look others up (Meta's business discovery): one connected in
// Analytics, the client's own first, then the studio's.
async function lookupKey(clientId: string | null, agencyId?: string): Promise<{ igId: string; token: string } | null> {
  const db = await agencyDb(agencyId);
  const { data } = await db
    .from("analytics_accounts")
    .select("external_id, client_id, details, analytics_connections(secrets, status, provider)")
    .eq("kind", "instagram")
    .order("created_at", { ascending: false })
    .limit(20);
  const rank = (c: string | null) => (c && c === clientId ? 0 : c === null ? 1 : 2);
  for (const a of [...(data ?? [])].sort((x, y) => rank(x.client_id) - rank(y.client_id))) {
    const conn = a.analytics_connections as { secrets: string | null; status: string; provider: string } | null;
    if (!conn || conn.provider !== "meta" || conn.status !== "active") continue;
    const keys = unseal<MetaKeys>(conn.secrets);
    const page = (a.details as { page?: string } | null)?.page;
    const token = (page && keys?.pages?.[page]) || keys?.user;
    if (token) return { igId: a.external_id, token };
  }
  return null;
}

// Instagram accounts by exact handle, when the studio or the client has connected an Instagram
// account in Analytics. Null: nothing to look them up with. `agencyId`: for work done outside
// that agency's own address.
export async function findInstagram(clientId: string | null, handles: string[], agencyId?: string): Promise<CreatorHit[] | null> {
  const key = await lookupKey(clientId, agencyId).catch(() => null);
  if (!key) return null;
  const hits = await Promise.all(
    handles.slice(0, 3).map(async (handle): Promise<CreatorHit | null> => {
      try {
        const fields = `business_discovery.username(${handle}){username,name,profile_picture_url,followers_count}`;
        const { ok, body } = await call<{ business_discovery?: Record<string, unknown> } | null>(
          providerUrl("graph.facebook.com", `/${VERSION}/${encodeURIComponent(key.igId)}?${new URLSearchParams({ fields, access_token: key.token })}`),
          { timeout: QUICK },
        );
        const found = ok ? body?.business_discovery : null;
        if (!found) return null;
        const followers = Number(found.followers_count);
        return {
          platform: "instagram",
          handle: (text(found.username, 30) ?? handle).toLowerCase(),
          name: text(found.name),
          picture: https(found.profile_picture_url),
          followers: Number.isFinite(followers) ? followers : null,
          found: true,
        };
      } catch {
        return null;
      }
    }),
  );
  return hits.filter((h): h is CreatorHit => !!h);
}

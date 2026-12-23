import "server-only";
import type { Db } from "@/lib/supabase/admin";
import { agencyDb } from "@/lib/supabase/agency";
import { inBatches, standIn } from "./http";
import { KIND, type Kind, type PostRow } from "./types";

// The pictures of the posts, and of the pages themselves. Meta's links to them stop working
// after a few days, so each picture is copied into the "posts" bucket when its post is read; the
// screens then open the copy through a signed link. YouTube's links last: they're used as is.

const HOSTS = ["fbcdn.net", "cdninstagram.com"];
const TYPES: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };
const MAX_BYTES = 8 * 1024 * 1024;
// Copied in one reading, at most; the next one goes on.
const PER_ROUND = 160;

// Only Meta's own picture servers: the address comes from outside.
function known(url: string) {
  const test = standIn();
  if (test && url.startsWith(`${test}/`)) return true;
  try {
    const u = new URL(url);
    return u.protocol === "https:" && !u.port && HOSTS.some((h) => u.hostname === h || u.hostname.endsWith(`.${h}`));
  } catch {
    return false;
  }
}

export async function fetchPicture(url: string): Promise<{ bytes: ArrayBuffer; type: string } | null> {
  if (!known(url)) return null;
  try {
    const res = await fetch(url, { redirect: "error", cache: "no-store", signal: AbortSignal.timeout(12_000) });
    const type = (res.headers.get("content-type") ?? "").split(";")[0].trim().toLowerCase();
    if (!res.ok || !TYPES[type] || Number(res.headers.get("content-length") ?? 0) > MAX_BYTES) {
      await res.body?.cancel();
      return null;
    }
    const bytes = await res.arrayBuffer();
    return bytes.byteLength && bytes.byteLength <= MAX_BYTES ? { bytes, type } : null;
  } catch {
    return null;
  }
}

const folder = (agencyId: string, accountId: string) => `${agencyId}/${accountId}`;
const profilePath = (agencyId: string, accountId: string) => `${folder(agencyId, accountId)}/profile`;

type Page = { id: string; agency_id: string };

// Copies the pictures not kept yet, the newest posts first. `again` asks Meta for new links, for
// the posts whose link has already stopped working.
export async function keepPictures(db: Db, page: Page, profile: string | null, again?: (externalIds: string[]) => Promise<Map<string, string>>) {
  const { data } = await db
    .from("analytics_posts")
    .select("id, external_id, thumbnail_url")
    .eq("account_id", page.id)
    .is("picture_path", null)
    .not("thumbnail_url", "is", null)
    .order("posted_at", { ascending: false })
    .limit(PER_ROUND);
  const bucket = db.storage.from("posts");
  const copy = async (postId: string, url: string) => {
    const picture = await fetchPicture(url);
    if (!picture) return false;
    const path = `${folder(page.agency_id, page.id)}/${postId}.${TYPES[picture.type]}`;
    const { error } = await bucket.upload(path, picture.bytes, { contentType: picture.type, upsert: true, cacheControl: "604800" });
    if (error) {
      console.error("[analytics] picture not kept", error.message);
      return true;
    }
    await db.from("analytics_posts").update({ picture_path: path }).eq("id", postId);
    return true;
  };
  const ended: { id: string; external_id: string }[] = [];
  await inBatches(data ?? [], 8, async (post) => {
    if (!(await copy(post.id, post.thumbnail_url!))) ended.push(post);
  });
  if (ended.length && again) {
    const fresh = await again(ended.slice(0, 50).map((p) => p.external_id));
    await inBatches(ended.filter((p) => fresh.has(p.external_id)), 8, (post) => copy(post.id, fresh.get(post.external_id)!));
  }
  const face = profile ? await fetchPicture(profile) : null;
  if (face) await bucket.upload(profilePath(page.agency_id, page.id), face.bytes, { contentType: face.type, upsert: true, cacheControl: "86400" });
}

// ---------------------------------------------------------------- showing them

// Links are signed for a day and handed out again for half of one, so a picture already in the
// browser isn't loaded again each time a screen is drawn.
const LIFE_S = 24 * 3600;
const REUSE_MS = 12 * 3_600_000;
const signed = new Map<string, { url: string | null; until: number }>();

export async function links(paths: string[]): Promise<Map<string, string>> {
  const now = Date.now();
  const wanted = [...new Set(paths)].filter((p) => !((signed.get(p)?.until ?? 0) > now));
  if (wanted.length) {
    if (signed.size > 8000) signed.clear();
    const { data } = await (await agencyDb()).storage.from("posts").createSignedUrls(wanted, LIFE_S);
    // A picture that isn't there is asked again soon: the next reading may bring it.
    for (const d of data ?? []) if (d.path) signed.set(d.path, { url: d.signedUrl || null, until: now + (d.signedUrl ? REUSE_MS : 60_000) });
  }
  const out = new Map<string, string>();
  for (const p of paths) {
    const url = signed.get(p)?.url;
    if (url) out.set(p, url);
  }
  return out;
}

// Each post's picture, by post. Callers have read the posts through the person's own access.
export async function postPictures(posts: Pick<PostRow, "id" | "picture_path" | "thumbnail_url">[]): Promise<Map<string, string>> {
  const kept = await links(posts.flatMap((p) => p.picture_path ?? []));
  const out = new Map<string, string>();
  for (const p of posts) {
    const url = (p.picture_path && kept.get(p.picture_path)) || p.thumbnail_url;
    if (url) out.set(p.id, url);
  }
  return out;
}

// Each page's own picture, by page.
export async function pagePictures(agencyId: string, pages: { id: string; kind: Kind; picture_url: string | null }[]): Promise<Map<string, string>> {
  const meta = pages.filter((p) => p.picture_url && KIND[p.kind].provider === "meta");
  const kept = await links(meta.map((p) => profilePath(agencyId, p.id)));
  const out = new Map<string, string>();
  for (const p of pages) {
    const url = kept.get(profilePath(agencyId, p.id)) ?? p.picture_url;
    if (url) out.set(p.id, url);
  }
  return out;
}

// ---------------------------------------------------------------- removing them

// Once pages are gone: their pictures.
export async function removePictures(db: Db, agencyId: string, accountIds: string[]) {
  for (const id of accountIds) {
    try {
      for (;;) {
        const { data } = await db.storage.from("posts").list(folder(agencyId, id), { limit: 1000 });
        if (!data?.length) break;
        const { data: gone, error } = await db.storage.from("posts").remove(data.map((o) => `${folder(agencyId, id)}/${o.name}`));
        if (error || !gone?.length || data.length < 1000) break;
      }
    } catch (e) {
      console.error("[analytics] pictures left", id, e);
    }
  }
}

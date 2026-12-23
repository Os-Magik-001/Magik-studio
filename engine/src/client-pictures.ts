// The clients' faces: the profile picture of their Instagram, for the accounts the app couldn't
// see by itself (no Instagram connected in Analytics, or a personal account). The app leaves the
// client with picture_asked_at set; the picture is fetched here and copied where the app reads it
// (src/lib/client-pictures.ts): the private "posts" bucket, <agency id>/clients/<client id>.
//
// It takes a few seconds and runs beside the queue, so a long edit never holds it up.

import { db } from "./config.ts";
import { runFor } from "./agency.ts";
import { log } from "./job.ts";
import { apify } from "./research.ts";

type Asked = { id: string; agency_id: string; picture_handle: string | null; picture_at: string | null };
type Profile = { username?: string; profilePicUrl?: string; profilePicUrlHD?: string };

const HANDLE = /^[a-z0-9._]{1,30}$/;
const HOSTS = ["cdninstagram.com", "fbcdn.net"];
const TYPES = ["image/jpeg", "image/png", "image/webp"];
const MAX_BYTES = 8 * 1024 * 1024;
// After a failure on the way (the search is down, out of credit), a client waits this long.
const WAIT_MS = 15 * 60_000;
const waiting = new Map<string, number>();

// Only Instagram's own picture servers: the address comes from outside.
export function pictureUrl(items: Profile[], handle: string): string | null {
  const found = items.find((i) => i.username?.toLowerCase() === handle);
  for (const url of [found?.profilePicUrlHD, found?.profilePicUrl]) {
    try {
      const u = new URL(url ?? "");
      if (u.protocol === "https:" && !u.port && HOSTS.some((h) => u.hostname === h || u.hostname.endsWith(`.${h}`))) return u.toString();
    } catch {
      // No address, or not one.
    }
  }
  return null;
}

async function download(url: string): Promise<{ bytes: Buffer; type: string } | null> {
  const res = await fetch(url, { redirect: "error", signal: AbortSignal.timeout(20_000) });
  const type = (res.headers.get("content-type") ?? "").split(";")[0]!.trim().toLowerCase();
  if (!res.ok || !TYPES.includes(type) || Number(res.headers.get("content-length") ?? 0) > MAX_BYTES) {
    await res.body?.cancel();
    return null;
  }
  const bytes = Buffer.from(await res.arrayBuffer());
  return bytes.length && bytes.length <= MAX_BYTES ? { bytes, type } : null;
}

async function fetchPicture(client: Asked) {
  const handle = client.picture_handle ?? "";
  const url = HANDLE.test(handle) ? pictureUrl(await apify<Profile>("apify~instagram-profile-scraper", { usernames: [handle] }), handle) : null;
  const picture = url ? await download(url).catch(() => null) : null;
  if (picture) {
    const { error } = await db.storage.from("posts").upload(`${client.agency_id}/clients/${client.id}`, picture.bytes, { contentType: picture.type, upsert: true, cacheControl: "604800" });
    if (error) throw error;
  }
  // No such account, or no picture: a picture already kept stays, and is looked up again in a
  // week. Only if the client still has this account.
  const at = picture || client.picture_at ? new Date().toISOString() : null;
  const { error } = await db.from("clients").update({ picture_at: at, picture_asked_at: null }).eq("id", client.id).eq("picture_handle", handle);
  if (error) throw error;
  log(client.id, picture ? "client's picture kept" : "no picture found for this client's Instagram");
}

export async function fetchClientPictures() {
  const { data } = await db.from("clients").select("id, agency_id, picture_handle, picture_at").not("picture_asked_at", "is", null).order("picture_asked_at").limit(50);
  for (const client of data ?? []) {
    if ((waiting.get(client.id) ?? 0) > Date.now()) continue;
    try {
      await runFor(client.agency_id, { clientId: client.id }, () => fetchPicture(client));
      waiting.delete(client.id);
    } catch (err) {
      waiting.set(client.id, Date.now() + WAIT_MS);
      log(client.id, `client's picture not fetched: ${err instanceof Error ? err.message : String(err)}`);
    }
  }
}

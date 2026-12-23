import "server-only";
import { cache } from "react";
import { getAgency } from "@/lib/brand-server";
import { inBatches } from "@/lib/analytics/http";
import { fetchPicture, links, pagePictures } from "@/lib/analytics/pictures";
import { isKind, KIND, type Kind } from "@/lib/analytics/types";
import { findInstagram } from "@/lib/inspiration/lookup";
import { createPlatformClient, type Db } from "@/lib/supabase/admin";
import { agencyDb } from "@/lib/supabase/agency";

// A client's face: the profile picture of their Instagram, copied into the private "posts"
// bucket because Instagram's links to it stop working after a few days.
//
// The account is looked up through an Instagram account the studio connected in Analytics; when
// there is none, or it can't see this one (a personal account), the client is left for the edit
// engine (picture_asked_at), which fetches it (engine/src/client-pictures.ts).

// The engine writes to the same place.
const file = (agencyId: string, clientId: string) => `${agencyId}/clients/${clientId}`;
const now = () => new Date().toISOString();

// How long the screens say a picture is being fetched: past that the engine is off or busy.
const LOOKING_MS = 3 * 60_000;
// A kept picture is looked up again after this long.
const OLD_MS = 7 * 86_400_000;

export type PictureState = "none" | "looking" | "waiting" | "kept" | "missing";
type PictureRow = { picture_handle: string | null; picture_at: string | null; picture_asked_at: string | null };

export function pictureState(c: PictureRow): PictureState {
  if (!c.picture_handle) return "none";
  if (c.picture_at) return "kept";
  if (!c.picture_asked_at) return "missing";
  return Date.now() - Date.parse(c.picture_asked_at) < LOOKING_MS ? "looking" : "waiting";
}

// ---------------------------------------------------------------- showing them

// Every client's face in the studio, by client: their own picture, else the one of the page they
// connected in Analytics. It stays on the server: a screen takes the clients it already shows.
export const clientFaces = cache(async (): Promise<Map<string, string>> => {
  const [{ id: agencyId }, db] = await Promise.all([getAgency(), agencyDb()]);
  const [{ data: kept }, { data: pages }] = await Promise.all([
    db.from("clients").select("id, picture_at").not("picture_at", "is", null).limit(2000),
    db.from("analytics_accounts").select("id, client_id, kind, picture_url").eq("active", true).not("client_id", "is", null).not("picture_url", "is", null).order("created_at").limit(2000),
  ]);
  const own = new Map((kept ?? []).map((c) => [c.id, c.picture_at!]));
  const order = Object.keys(KIND);
  const others = (pages ?? [])
    .filter((p) => isKind(p.kind) && KIND[p.kind].social && !own.has(p.client_id!))
    .map((p) => ({ ...p, kind: p.kind as Kind }))
    .sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind));
  const [signed, faces] = await Promise.all([own.size ? links([...own.keys()].map((id) => file(agencyId, id))) : new Map<string, string>(), pagePictures(agencyId, others)]);

  const out = new Map<string, string>();
  for (const [id, at] of own) {
    const url = signed.get(file(agencyId, id));
    // A new picture takes the old one's place: the date makes the browser load it.
    if (url) out.set(id, `${url}&v=${Date.parse(at)}`);
  }
  for (const p of others) {
    const url = faces.get(p.id);
    if (url && !out.has(p.client_id!)) out.set(p.client_id!, url);
  }
  return out;
});

// ---------------------------------------------------------------- fetching them

// The client's Instagram has been saved: their picture is now this account's, still to fetch.
// False: nothing to fetch. `again`: asked for by hand, even when the account hasn't changed.
export async function askPicture(db: Db, clientId: string, handle: string | null, again = false): Promise<boolean> {
  const { data: client } = await db.from("clients").select("agency_id, picture_handle, picture_at").eq("id", clientId).maybeSingle();
  if (!client) return false;
  const same = client.picture_handle === handle;
  if (!handle && !client.picture_handle && !client.picture_at) return false;
  if (same && !again) return false;
  const { error } = await db
    .from("clients")
    .update({ picture_handle: handle, picture_asked_at: handle ? now() : null, ...(same ? {} : { picture_at: null }) })
    .eq("id", clientId);
  if (error) console.error("[pictures] not asked", error.message);
  if (!handle) await removeClientPicture(db, client.agency_id, clientId);
  return !!handle && !error;
}

// Fetched right away through the studio's own Instagram. False: left for the engine.
export async function fetchClientPicture(agencyId: string, clientId: string, handle: string): Promise<boolean> {
  try {
    const hit = (await findInstagram(clientId, [handle], agencyId))?.[0];
    const picture = hit?.picture ? await fetchPicture(hit.picture) : null;
    if (!picture) return false;
    const db = await agencyDb(agencyId);
    const { error } = await db.storage.from("posts").upload(file(agencyId, clientId), picture.bytes, { contentType: picture.type, upsert: true, cacheControl: "604800" });
    if (error) throw error;
    // Only if the client still has this account.
    await db.from("clients").update({ picture_at: now(), picture_asked_at: null }).eq("id", clientId).eq("picture_handle", handle);
    return true;
  } catch (e) {
    console.error("[pictures] not kept", clientId, e);
    return false;
  }
}

// Once a day, every studio's: people change their picture.
export async function refreshClientPictures() {
  const { data } = await createPlatformClient()
    .from("clients")
    .select("id, agency_id, picture_handle")
    .not("picture_handle", "is", null)
    .is("picture_asked_at", null)
    .lt("picture_at", new Date(Date.now() - OLD_MS).toISOString())
    .order("picture_at")
    .limit(300);
  await inBatches(data ?? [], 4, async (c) => {
    if (await fetchClientPicture(c.agency_id, c.id, c.picture_handle!)) return;
    await (await agencyDb(c.agency_id)).from("clients").update({ picture_asked_at: now() }).eq("id", c.id).eq("picture_handle", c.picture_handle!);
  });
}

export async function removeClientPicture(db: Db, agencyId: string, clientId: string) {
  const { error } = await db.storage.from("posts").remove([file(agencyId, clientId)]);
  if (error) console.error("[pictures] left", clientId, error.message);
}

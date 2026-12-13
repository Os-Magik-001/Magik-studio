import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { Db } from "@/lib/supabase/admin";
import type { InspirationItem, InspirationKind, InspirationPlatform } from "./links";

// A client's inspiration (Settings > Inspiration): read with the viewer's access, or with the
// worker's key for the agents.

export async function loadInspiration(clientId: string, db?: Db): Promise<InspirationItem[]> {
  const supabase = db ?? (await createClient());
  const { data } = await supabase
    .from("client_inspirations")
    .select("id, kind, platform, url, handle, name, picture_url, thumbnail_url, title, note")
    .eq("client_id", clientId)
    .order("position", { ascending: false })
    .order("created_at", { ascending: false })
    .limit(200);
  return (data ?? []).map((r) => ({
    id: r.id,
    kind: r.kind as InspirationKind,
    platform: r.platform as InspirationPlatform,
    url: r.url,
    handle: r.handle,
    name: r.name,
    picture: r.picture_url,
    thumbnail: r.thumbnail_url,
    title: r.title,
    note: r.note,
  }));
}

const PLATFORM = { instagram: "Instagram", tiktok: "TikTok" } as const;

// For the strategist and the scriptwriter: what the client picked themselves, as a short list.
export function describeInspiration(items: InspirationItem[]): string | null {
  const creators = items.filter((i) => i.kind === "creator").slice(0, 12);
  const videos = items.filter((i) => i.kind === "video").slice(0, 12);
  if (!creators.length && !videos.length) return null;
  const note = (i: InspirationItem) => (i.note ? ` (the client: "${i.note.replace(/\s+/g, " ")}")` : "");
  return [
    creators.length && `Creators the client follows and likes:\n${creators.map((c) => `  - @${c.handle ?? "?"} on ${PLATFORM[c.platform]}${c.name ? `, ${c.name}` : ""}${note(c)}`).join("\n")}`,
    videos.length && `Videos the client loves:\n${videos.map((v) => `  - ${v.url}${v.handle ? ` by @${v.handle}` : ""}${v.title ? `: "${v.title.replace(/\s+/g, " ").slice(0, 140)}"` : ""}${note(v)}`).join("\n")}`,
  ]
    .filter(Boolean)
    .join("\n");
}

// The same, read for one client (the agents' runs).
export async function inspirationFor(clientId: string, db?: Db) {
  return describeInspiration(await loadInspiration(clientId, db).catch(() => []));
}
